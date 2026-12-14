// Kepler (obs.itu.edu.tr) grades client: spec/PoC for the app. Endpoints from itu-sdk docs/kepler-api.md.
// girisv3 HTTP login → session cookies → GET /ogrenci/auth/jwt → Bearer on /api/ogrenci/*.
// Prints response SHAPES and counts only (grades are private).
//   ITU_USER=.. ITU_PASS=.. [ITU_PROXY=socks5h://host:port] node scripts/kepler.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OBS = 'https://obs.itu.edu.tr';
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36';
const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'ninova-'));
const jar = join(dir, 'jar.txt');
process.on('exit', () => rmSync(dir, { recursive: true, force: true })); // cookies never outlive the run

// curl wrapper: shared cookie jar, follows redirects, returns { body, url, code, headers }.
function http(url, extra = [], { out } = {}) {
  const hdr = join(dir, 'h.txt'), bodyFile = out || join(dir, 'b.bin');
  const a = ['-sS', '-m', '120', '-L', '--max-redirs', '12', '-A', UA, '-b', jar, '-c', jar, '-D', hdr, '-o', bodyFile, '-w', '%{http_code} %{url_effective}'];
  if (process.env.ITU_PROXY) a.push('--proxy', process.env.ITU_PROXY);
  const read = (f) => (existsSync(f) ? execFileSync('cat', [f], { encoding: 'latin1', maxBuffer: 1 << 27 }) : '');
  let res;
  // Flaky links to ITU drop connections now and then. Retry GETs only; a POST may have reached the server.
  const tries = extra.length ? 1 : 6;
  for (let i = 1; ; i++) try { res = execFileSync('curl', [...a, ...extra, url], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); break; }
  catch (e) {
    if (i < tries && [7, 28, 35, 56, 97].includes(e.status)) { execFileSync('sleep', ['10']); continue; }
    // Never echo the command line: it holds the password and form state. Show only the redirect chain (no query strings).
    const chain = (read(hdr).match(/^(HTTP\/\S+ \d+|location: [^\r\n?]*)/gim) || []).join('\n  ');
    console.error(`✗ curl exit ${e.status} on ${new URL(url).pathname}\n  ${chain}`); process.exit(4);
  }
  const [code, eff] = res.split(' ');
  return { code: +code, url: eff, headers: read(hdr), body: out ? '' : read(bodyFile) };
}

// girisv3 encodes hidden values as entities (hfAppName); sending them raw → Error.aspx.
const unescapeHtml = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|lt|gt|apos);/gi, (_, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1))
  : { amp: '&', quot: '"', lt: '<', gt: '>', apos: "'" }[e.toLowerCase()]);
const hidden = (html) => Object.fromEntries(
  [...html.matchAll(/<input[^>]*type="hidden"[^>]*>/gi)].map(([t]) => [
    (t.match(/name="([^"]*)"/) || [])[1], unescapeHtml((t.match(/value="([^"]*)"/) || [])[1] ?? ''),
  ]).filter(([n]) => n));

const form = (fields, flag = '--data-urlencode') => Object.entries(fields).flatMap(([k, v]) => [flag, `${k}=${v}`]);

// Walk OBS → girisv3 → OBS: post the password once, follow meta/JS/auto-post hops (as itu-sdk does).
function login() {
  const { ITU_USER: user, ITU_PASS: pass } = process.env;
  if (!user || !pass) { console.error('need ITU_USER / ITU_PASS'); process.exit(1); }
  let p = http(`${OBS}/ogrenci/`), posted = false;
  for (let i = 0; i < 8; i++) {
    const host = new URL(p.url).host;
    console.log(`  step ${i}: ${host}${new URL(p.url).pathname}`);
    if (host === 'obs.itu.edu.tr') return;
    if (/Error\.aspx/.test(p.url)) { console.error(`✗ girisv3 error: ${new URL(p.url).searchParams.get('msg') ?? '?'}`); process.exit(2); }
    const act = (p.body.match(/<form[^>]*action="([^"]*)"/) || [])[1];
    const actionUrl = act && new URL(act.replace(/&amp;/g, '&'), p.url).href;
    if (/tbPassword/.test(p.body)) {
      if (posted) { console.error('✗ login rejected'); process.exit(2); }
      posted = true;
      p = http(actionUrl, form({ ...hidden(p.body), ctl00$ContentPlaceHolder1$tbUserName: user,
        ctl00$ContentPlaceHolder1$tbPassword: pass, ctl00$ContentPlaceHolder1$btnLogin: 'Giriş / Login' }));
      continue;
    }
    const meta = p.body.match(/http-equiv="refresh"[^>]*url=([^"']+)/i) || p.body.match(/location(?:\.href)?\s*=\s*['"]([^'"]+)['"]/);
    if (meta) { p = http(new URL(meta[1], p.url).href); continue; }
    if (actionUrl && !/type="(text|password)"/i.test(p.body)) { p = http(actionUrl, form(hidden(p.body))); continue; }
    console.error(`✗ stuck at ${host}${new URL(p.url).pathname}`); process.exit(2);
  }
  console.error('✗ too many login steps'); process.exit(2);
}

const shape = (v, d = 0) => Array.isArray(v) ? `[${v.length}× ${v.length ? shape(v[0], d + 1) : '?'}]`
  : v && typeof v === 'object' ? (d > 2 ? '{…}' : `{${Object.keys(v).map((k) => `${k}:${shape(v[k], d + 1)}`).join(', ')}}`) : typeof v;

login();
const jwt = http(`${OBS}/ogrenci/auth/jwt`).body.trim().replace(/^"|"$/g, '');
if (jwt.split('.').length !== 3) { console.error('✗ no JWT'); process.exit(3); }
console.log(`✓ JWT (${jwt.length} chars)`);
const api = (path) => JSON.parse(http(`${OBS}/api/ogrenci/${path}`, ['-H', `Authorization: Bearer ${jwt}`]).body);
const donem = api('DonemListesi/');
console.log('DonemListesi', shape(donem));
const list = donem.ogrenciDonemListesi;
const cur = Math.max(...list.map((d) => d.akademikDonemId));
const last = list.find((d) => d.sonAkademikDurumDonemId)?.akademikDonemId ?? cur;
console.log('AkademikDurum', shape(api(`AkademikDurum/${last}`)));
console.log('SinifHarfNotuListesi', shape(api(`Sinif/SinifHarfNotuListesi/${last}`)));
// In-term grades: probe every class of the current and previous term until one has rows.
for (const d of [cur, last]) {
  const k = api(`sinif/KayitliSinifListesi/${d}`);
  if (d === cur) console.log('KayitliSinifListesi', shape(k));
  for (const c of k.kayitSinifResultList ?? []) {
    const r = api(`Sinif/SinifDonemIciNotListesi/${c.sinifId}`);
    console.log(`  ${d} ${c.dersKodu}: ${r.sinifDonemIciNotListesi?.length ?? 0} rows`);
    if (r.sinifDonemIciNotListesi?.length) { console.log('SinifDonemIciNotListesi', shape(r)); process.exit(0); }
  }
}
