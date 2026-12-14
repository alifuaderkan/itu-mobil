// Ninova web client (ASP.NET WebForms) — spec/PoC for the app. Reversed from ninova.itu.edu.tr + itu-sdk docs.
//
// Auth: plain-HTTP girisv3 login with ITU_USER / ITU_PASS (no captcha), cookies in a temp jar.
//
//   node scripts/ninova.mjs info      --eid E --sinif S --odev O               # parse page, no side effects
//   node scripts/ninova.mjs submitted --eid E --sinif S --odev O --out f.zip   # "Yüklediğiniz ödev dosyalarını indirin"
//   node scripts/ninova.mjs board                                              # message board of each course (read-only), raw HTML to $OUT_DIR
//   node scripts/ninova.mjs files                                              # course list + DersDosyalari of each (names only)
//   node scripts/ninova.mjs upload    --eid E --sinif S --odev O --file x.pdf [--submit]   # dry run unless --submit
//
//   ITU_PROXY=socks5h://host:port   # optional, if ITU resets your IP
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = 'https://ninova.itu.edu.tr';
// A bare 'Mozilla/5.0' (or okhttp) UA makes Ninova ignore its auth cookie → login loop. Must look like a real browser.
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36';
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : undefined; };
const cmd = process.argv[2];
const [eId, sinifId, odevId] = [arg('eid'), arg('sinif'), arg('odev')];
if (!['info', 'submitted', 'upload', 'files', 'board'].includes(cmd) || (!['files', 'board'].includes(cmd) && (!eId || !sinifId || !odevId))) {
  console.error('usage: ninova.mjs info|submitted|upload --eid E --sinif S --odev O [...]'); process.exit(1);
}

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

// girisv3 login: GET site login → girisv3 form → POST hidden fields + creds → back on Ninova.
function login() {
  const { ITU_USER: user, ITU_PASS: pass } = process.env;
  if (!user || !pass) { console.error('need ITU_USER / ITU_PASS'); process.exit(1); }
  const p = http(`${BASE}/Login.aspx?ReturnUrl=/Kampus1`);
  if (!/girisv3\.itu\.edu\.tr/.test(p.url)) return; // already logged in
  const action = new URL((p.body.match(/<form[^>]*action="([^"]*)"/) || [])[1].replace(/&amp;/g, '&'), p.url).href;
  const f = { ...hidden(p.body),
    ctl00$ContentPlaceHolder1$tbUserName: user, ctl00$ContentPlaceHolder1$tbPassword: pass,
    ctl00$ContentPlaceHolder1$btnLogin: 'Giriş / Login' };
  const r = http(action, form(f));
  if (!/ninova\.itu\.edu\.tr/.test(r.url) || /tbPassword/.test(r.body)) { console.error('✗ login failed'); process.exit(2); }
  console.log('✓ logged in to Ninova');
}

const pageUrl = `${BASE}/Sinif/${eId}.${sinifId}/Odev/${odevId}`;
login();

if (cmd === 'board') {
  // Read-only: lists each course's /MesajPanosu threads and saves raw pages for parser work (never posts).
  const out = process.env.OUT_DIR || dir;
  const k = http(`${BASE}/Kampus1`);
  const courses = [...new Set([...k.body.matchAll(/href="\/Sinif\/(\d+\.\d+)"/g)].map((m) => m[1]))];
  let saved = 0;
  for (const c of courses) {
    const b = http(`${BASE}/Sinif/${c}/MesajPanosu`);
    const threads = [...new Set([...b.body.matchAll(/href=["']([^"']*MesajPanosu\/\d+[^"']*)["']/g)].map((m) => m[1]))];
    console.log(`  ${c}: HTTP ${b.code}, ${threads.length} thread links, ${b.body.length} B`);
    writeFileSync(join(out, `board-${c}.html`), b.body, "latin1");
    if (threads.length && saved < 2) {
      writeFileSync(join(out, `board-${c}.html`), b.body, 'latin1');
      const t = http(new URL(threads[0].replace(/&amp;/g, '&'), `${BASE}/Sinif/${c}/MesajPanosu`).href);
      writeFileSync(join(out, `thread-${c}.html`), t.body, 'latin1');
      console.log(`    saved board + first thread (${threads[0]}) to ${out}`);
      saved++;
    }
  }
  process.exit(0);
}

if (cmd === 'files') {
  const k = http(`${BASE}/Kampus1`);
  // Course links: <a href="/Sinif/{dersId}.{sinifId}">…</a>; print the raw anchor shape once to pin the parser.
  const courses = [...new Map([...k.body.matchAll(/<a[^>]*href="\/Sinif\/(\d+\.\d+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()])).entries()];
  console.log(`Kampus1: ${courses.length} courses`);
  const a0 = k.body.match(/<a[^>]*href="\/Sinif\/\d+\.\d+"[^>]*>[\s\S]{0,300}/);
  if (a0) console.log('  first anchor html:', a0[0].replace(/\s+/g, ' ').slice(0, 300));
  let probed = false;
  for (const [c, name] of courses) {
    const d = http(`${BASE}/Sinif/${c}/DersDosyalari`);
    const rows = [...d.body.matchAll(/<tr[\s\S]*?<\/tr>/g)].map((m) => m[0]).filter((r) => /href="[^"]*\?g\d+"/.test(r));
    console.log(`  ${c} ${name.slice(0, 40)}: ${rows.length} rows`);
    if (rows.length && !probed) {
      probed = true;
      console.log('  first row html:', rows[0].replace(/\s+/g, ' ').slice(0, 600));
      const href = rows[0].match(/href="([^"]*\?g\d+)"/)[1].replace(/&amp;/g, '&');
      const out = join(dir, 'f.bin');
      const r = http(new URL(href, `${BASE}/Sinif/${c}/DersDosyalari`).href, [], { out });
      const h = (x) => (r.headers.match(new RegExp(`${x}:[^\\r\\n]*`, 'gi')) || ['-']).pop();
      console.log(`  first link → HTTP ${r.code} | ${h('content-type')} | ${h('content-disposition')} | ${statSync(out).size} B`);
    }
  }
  process.exit(0);
}

if (cmd === 'info' || cmd === 'submitted') {
  const p = http(pageUrl);
  const h = hidden(p.body);
  const title = (p.body.match(/<h1>\s*([^<]*?)\s*<\/h1>/) || [])[1];
  const canDownload = /lbOdevDosyalar/.test(p.body);
  const files = [...p.body.matchAll(/href="(\/Sinif\/[^"]*\?g\d+)">([^<]+)<\/a>/g)].map((m) => `${m[2]} → ${m[1]}`);
  console.log(`  ödev: ${title}  | viewstate parts: ${h.__VIEWSTATEFIELDCOUNT ?? 1} | submitted-files button: ${canDownload}`);
  files.forEach((f) => console.log(`  kaynak: ${f}`));
  if (cmd === 'submitted') {
    if (!canDownload) { console.error('✗ nothing submitted for this assignment'); process.exit(3); }
    const out = arg('out') || 'submitted.bin';
    // Postback of the "Yüklediğiniz ödev dosyalarını indirin" LinkButton — read-only on the server.
    const r = http(pageUrl, form({ ...h, __EVENTTARGET: 'ctl00$ContentPlaceHolder1$lbOdevDosyalar', __EVENTARGUMENT: '' }), { out });
    const type = (r.headers.match(/content-type:\s*([^\r\n;]*)/gi) || []).pop();
    const disp = (r.headers.match(/content-disposition:[^\r\n]*/i) || ['-'])[0];
    console.log(`  HTTP ${r.code} ${type} | ${disp} → ${out} (${statSync(out).size} B)`);
  }
}

if (cmd === 'upload') {
  const p = http(`${pageUrl}/OdevGonder`);
  const fileField = (p.body.match(/name="([^"]*\$fuUpload)"/) || [])[1];
  if (!fileField) { console.error('✗ no upload field (closed or not allowed)'); process.exit(3); }
  console.log(`  file field: ${fileField}`);
  if (!process.argv.includes('--submit')) { console.log('DRY RUN — pass --submit to upload (replaces the previous submission).'); process.exit(0); }
  const file = arg('file');
  if (!file || !existsSync(file)) { console.error(`✗ --file not found: ${file}`); process.exit(1); }
  if (statSync(file).size > 50 * 1024 * 1024) { console.error('✗ over 50 MB'); process.exit(1); }
  const f = { ...hidden(p.body), __EVENTTARGET: 'ctl00$ContentPlaceHolder1$lbEkle', __EVENTARGUMENT: '' };
  const r = http(`${pageUrl}/OdevGonder`, [...form(f, '--form-string'), '-F', `${fileField}=@${file};type=application/pdf`]);
  console.log(/uyari-yesil/.test(r.body) ? '✓ upload accepted' : '✗ upload not confirmed');
}
