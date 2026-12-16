// Publish an `expo export --platform android` build as an OTA update to the Cloudflare Worker's KV (ota/worker.js).
// Run from app/: node scripts/ota-publish.mjs <distDir> <expoConfig.json> <runtimeVersion>
// Env: CF_API_TOKEN, CF_ACCOUNT_ID, CF_KV_NAMESPACE, OTA_BASE (e.g. https://itu-ota.x.workers.dev), OTA_SIGNING_KEY
// (PEM; required for upload). Without the CF variables it is a dry run: builds and prints the manifest, uploads nothing.
import { createHash, createSign, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const [dist, configPath, runtime] = process.argv.slice(2);
if (!dist || !configPath || !runtime) throw new Error('usage: ota-publish.mjs <distDir> <expoConfig.json> <runtimeVersion>');
const { CF_API_TOKEN: token, CF_ACCOUNT_ID: account, CF_KV_NAMESPACE: ns } = process.env;
const base = (process.env.OTA_BASE ?? 'https://itu-ota.example.workers.dev').replace(/\/$/, '');
const dry = !(token && account && ns);
const key = process.env.OTA_SIGNING_KEY;
if (!dry && !key) throw new Error('OTA_SIGNING_KEY missing: signed apps would reject the update');
// expo-signature header value for a part body (RSA-SHA256, PKCS#1 v1.5), verified by the app against certs/certificate.pem.
const sign = (body) => `sig="${createSign('RSA-SHA256').update(body).sign(key, 'base64')}", keyid="main", alg="rsa-v1_5-sha256"`;

const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ttf: 'font/ttf', otf: 'font/otf', json: 'application/json' };
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// expo-updates asset entry: `key` (md5 hex) names the file in KV and the URL, `hash` (base64url sha256) is what the
// client verifies the download against.
function asset(path, ext, contentType) {
  const bytes = readFileSync(join(dist, path));
  const key = createHash('md5').update(bytes).digest('hex');
  return { bytes, entry: { hash: b64url(createHash('sha256').update(bytes).digest()), key, contentType, fileExtension: `.${ext}`, url: `${base}/a/${key}` } };
}

const meta = JSON.parse(readFileSync(join(dist, 'metadata.json'), 'utf8')).fileMetadata.android;
const launch = asset(meta.bundle, 'bundle', 'application/javascript');
const assets = meta.assets.map((a) => asset(a.path, a.ext, TYPES[a.ext] ?? 'application/octet-stream'));
const manifest = {
  id: randomUUID(),
  createdAt: new Date().toISOString(),
  runtimeVersion: runtime,
  launchAsset: launch.entry,
  assets: assets.map((a) => a.entry),
  metadata: {},
  extra: { expoClient: JSON.parse(readFileSync(configPath, 'utf8')) },
};
const all = [launch, ...assets];
console.log(`update ${manifest.id} · runtime ${runtime} · ${all.length} files · ${(all.reduce((n, a) => n + a.bytes.length, 0) / 1048576).toFixed(1)} MB`);
if (new Set(all.map((a) => a.entry.key)).size !== all.length) console.log('(duplicate files share one KV entry)');
if (dry) { console.log(JSON.stringify({ ...manifest, extra: '…' }, null, 2)); process.exit(0); }

const api = `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${ns}`;
const auth = { Authorization: `Bearer ${token}` };
async function cf(path, init) {
  const r = await fetch(api + path, { ...init, headers: { ...auth, ...init?.headers } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false) throw new Error(`KV ${init?.method ?? 'GET'} ${path.split('?')[0]} → ${r.status} ${JSON.stringify(j.errors ?? '')}`);
  return j;
}
async function put(key, bytes, metadata) {
  const form = new FormData();
  form.set('value', new Blob([bytes]));
  form.set('metadata', JSON.stringify(metadata ?? {}));
  await cf(`/values/${encodeURIComponent(key)}`, { method: 'PUT', body: form });
}

// Assets are content-addressed: upload only what KV doesn't have yet (free plan allows 1000 writes/day).
const have = new Set();
for (let cursor = ''; ;) {
  const j = await cf(`/keys?prefix=a:&limit=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
  j.result.forEach((k) => have.add(k.name));
  cursor = j.result_info?.cursor;
  if (!cursor) break;
}
const missing = [...new Map(all.map((a) => [a.entry.key, a])).values()].filter((a) => !have.has(`a:${a.entry.key}`));
for (const a of missing) await put(`a:${a.entry.key}`, a.bytes, { contentType: a.entry.contentType });
// Asset keys still in use: every runtime's current manifest (incl. the one about to be replaced, so a phone mid-download
// of the previous update still finds its files). Read before the manifest is overwritten.
async function assetKeysInUse() {
  const names = [];
  for (let cursor = ''; ;) {
    const j = await cf(`/keys?prefix=m:&limit=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    j.result.forEach((k) => names.push(k.name));
    cursor = j.result_info?.cursor;
    if (!cursor) break;
  }
  const keep = new Set();
  for (const n of names) {
    const r = await fetch(`${api}/values/${encodeURIComponent(n)}`, { headers: auth });
    if (!r.ok) throw new Error(`KV GET ${n} → ${r.status}`);
    const m = await r.json();
    for (const a of [m.launchAsset, ...(m.assets ?? [])]) if (a?.key) keep.add(`a:${a.key}`);
  }
  return keep;
}
const keep = await assetKeysInUse();
// Manifest last, so no client ever sees an update whose files aren't there yet. The worker serves these exact bytes.
const body = JSON.stringify(manifest);
await put(`m:${runtime}`, Buffer.from(body), { sig: sign(body) });
// Signed apps also demand a signed "no update" answer; same bytes every time, so store it once per publish.
const none = JSON.stringify({ type: 'noUpdateAvailable' });
await put('d:none', Buffer.from(none), { sig: sign(none) });
console.log(`uploaded ${missing.length} new files + manifest`);
// KV free plan holds 1 GB and every JS change adds a bundle: drop assets no manifest points to any more.
for (const a of all) keep.add(`a:${a.entry.key}`);
const stale = [...have].filter((k) => !keep.has(k));
for (let i = 0; i < stale.length; i += 10000) await cf('/bulk', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(stale.slice(i, i + 10000)) });
console.log(`removed ${stale.length} unused files`);
