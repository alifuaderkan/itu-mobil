// Dumps the response shape of authed mobile-API methods (keys + first item) to discover fields for new screens.
// ITU_USER / ITU_PASS / ITU_PROXY env; extra params per method below. Output is the user's own data: keep it local.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const call = (p) => {
  const qs = Object.keys(p).sort().map((k) => `${k}=${encodeURIComponent(p[k])}`).join('&');
  const a = ['-sS', '-m', '60', '-A', 'ITUMobil/4.2.0', `https://mobil.itu.edu.tr/v2/service/service.aspx?${qs}`];
  if (process.env.ITU_PROXY) a.unshift('--proxy', process.env.ITU_PROXY);
  let out;
  // The login URL carries the password (base64): a thrown execFileSync error would print it, so report only the exit code.
  try { out = execFileSync('curl', a, { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch (e) { console.error(`✗ curl failed (exit ${e.status}) on ${p.method}`); process.exit(1); }
  try { return JSON.parse(out); } catch { return { _html: out.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 160) }; }
};

const SecurityId = randomUUID().replace(/-/g, '').slice(0, 16);
const s = call({ method: 'LoginSessionEncoded', UserName: b64(process.env.ITU_USER), Password: b64(process.env.ITU_PASS),
  SecurityId, DeviceName: 'probe', DeviceModel: 'probe', OSType: '0', Locale: 'tr' }).Session;
const auth = { Token: s.Token, SecurityId, Locale: 'tr' };

const methods = (process.argv[2] || 'NinovaGetKisiSinifList,NinovaGetirKisiTumOdevler,NinovaGetirKisiDuyurular,NinovaGetirKisiAjanda,GetPersonNotificationList,GetPersonalInformationV2,PortalServicesGetMenuItemList').split(',');
const extra = JSON.parse(process.argv[3] || '{}');
for (const m of methods) {
  const r = call({ method: m, ...auth, ...(extra[m] || {}) });
  const lists = Object.entries(r).filter(([, v]) => Array.isArray(v));
  console.log(`\n=== ${m}: StatusCode=${r.StatusCode} ${r.ResultMessage ?? ''} ${r._html ?? ''}`);
  console.log('keys:', Object.keys(r).join(', '));
  for (const [k, v] of lists) console.log(`${k}[${v.length}] first:`, (process.env.KEYS ? Object.keys(v[0] ?? {}).join(", ") : JSON.stringify(v[0])?.slice(0, 700)));
  const objs = Object.entries(r).filter(([, v]) => v && typeof v === 'object' && !Array.isArray(v));
  for (const [k, v] of objs) console.log(`${k}:`, JSON.stringify(v).slice(0, 700));
}
