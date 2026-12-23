

// Raw errors (fetch's English "Network request failed", HTTP codes) → one short Turkish sentence the student can act on.
// Messages the app already wrote in Turkish pass through unchanged.
export function humanError(e: unknown): string {
  const m = String((e as Error)?.message ?? e ?? '');
  // Expo's fetch prefixes everything with "fetch failed: ", our own timeout included ("…has been canceled"), so timeouts go first.
  if (/abort|cancell?ed|timed? ?out/i.test(m)) return 'İTÜ sunucusu yanıt vermedi. Biraz sonra tekrar dene.';
  if (/fetch failed|network request failed|failed to fetch|network error/i.test(m)) return 'İnternet bağlantısı yok gibi görünüyor. Bağlanınca tekrar dene.';
  if (/HTTP 5\d\d|\(5\d\d\)/.test(m)) return 'İTÜ sunucusunda bir sorun var. Biraz sonra tekrar dene.';
  if (/HTTP 4\d\d|JSON|Unexpected token/i.test(m)) return 'İTÜ beklenmedik bir yanıt verdi. Tekrar dene.';
  // programming errors (a bug, not the network) shouldn't reach the student as JS jargon
  if (/is not a function|is not an object|undefined is not|Cannot read propert|is not defined/i.test(m)) return 'Beklenmedik bir hata oldu. Tekrar dene.';
  return m || 'Yüklenemedi';
}

// ─── util ────────────────────────────────────────────────────────────────────────────────────────────────
// API dates come as "/Date(ms)/".
export const parseDate = (v: string) => new Date(Number(/\d+/.exec(v ?? '')?.[0] ?? 0));

export const fmtDate = (v: string) =>
  parseDate(v).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

// Local calendar day as YYYY-MM-DD (the menu API's Day parameter).
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Ninova text uses "\n\r\n" paragraph breaks.
export const cleanText = (s: string) => (s ?? '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();

// ─── prefetch ────────────────────────────────────────────────────────────────────────────────────────────
// Start slow loads when the app opens, not when their tab is first tapped. A screen's first load takes the
// in-flight promise (once); pull-to-refresh fetches fresh. Failures aren't kept, so the screen just retries.
const inflight = new Map<string, Promise<unknown>>();

export function prefetch<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const p = fn();
  inflight.set(key, p);
  p.catch(() => inflight.delete(key));
  return p;
}

export function take<T>(key: string): Promise<T> | undefined {
  const p = inflight.get(key) as Promise<T> | undefined;
  inflight.delete(key);
  return p;
}

// ─── usage ───────────────────────────────────────────────────────────────────────────────────────────────
// What the user opens most. Every visit adds 1 and older visits fade a little (x0.98), so habits that change are followed.
export type Usage = Record<string, number>;
export function bumpUsage(u: Usage, key: string): Usage {
  const n: Usage = {};
  for (const k in u) n[k] = u[k] * 0.98;
  n[key] = (n[key] ?? 0) + 1;
  return n;
}
export const rankedUsage = (u: Usage) => Object.entries(u).sort((a, b) => b[1] - a[1]).map(([k]) => k);

// ─── html ────────────────────────────────────────────────────────────────────────────────────────────────
// Pure HTML helpers for ITU's server-rendered pages (no RN imports, so they can be unit-checked in Node).

// girisv3 encodes hidden values as entities (e.g. hfAppName "Öğrenci&#32;…"); sending them raw → Error.aspx.
const ENTITIES: Record<string, string> = { amp: '&', quot: '"', lt: '<', gt: '>', apos: "'", nbsp: ' ', ouml: 'ö', Ouml: 'Ö', uuml: 'ü', Uuml: 'Ü', ccedil: 'ç', Ccedil: 'Ç',
  gbreve: 'ğ', Gbreve: 'Ğ', scedil: 'ş', Scedil: 'Ş', imath: 'ı', Idot: 'İ', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', ndash: '–', mdash: '—', hellip: '…', bull: '•' };
export const unescapeHtml = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
  e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTITIES[e] ?? ENTITIES[e.toLowerCase()] ?? m);

// Portal notifications arrive as a whole HTML page with JSON-escaped quotes (and cut mid-tag in the list view).
export const notifText = (s: string) => {
  if (!/<(?:html|p|br|div|h\d)\b/i.test(s ?? '')) return s ?? '';
  return unescapeHtml(s.replace(/\\"/g, '"').replace(/<(head|style|script)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>|<\/(?:p|div|h\d|li|tr)>/gi, '\n').replace(/<li\b[^>]*>/gi, '• ').replace(/<[^>]*>?$|<[^>]*>/g, ''))
    .split('\n').map((x) => x.trim()).join('\n');
};

export function hiddenFields(html: string) {
  const out: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<input[^>]*type="hidden"[^>]*>/gi)) {
    const name = /name="([^"]*)"/.exec(tag)?.[1];
    if (name) out[name] = unescapeHtml(/value="([^"]*)"/.exec(tag)?.[1] ?? '');
  }
  return out;
}

// Is this the page we asked for? An error/maintenance page or the login form would otherwise parse as "nothing here".
// Every real Ninova/portal page is a WebForms page, so it has a <form>.
export const isSitePage = (html: string, url: string, host: string) =>
  new URL(url).host === host && !/tbPassword/.test(html) && /<form[\s>]/i.test(html);

export type Table = { headers: string[]; rows: string[][]; raw: string[] };
const cellText = (h: string) => unescapeHtml(h.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
// Every <table> as headers + data rows, tags stripped; raw[i] = row i's inner HTML (for links/inputs the text drops).
// shortcut: non-greedy match assumes data tables aren't nested
// (true on the portal yurt pages, ASP.NET repeaters); revisit if a page nests one data table inside another.
export function parseTables(html: string): Table[] {
  return [...html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)].map(([, body]) => {
    const trs = [...body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)]
      .map((m) => ({ cells: [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => cellText(c[1])), raw: m[1] }))
      .filter((r) => r.cells.some((c) => c) || /type="file"/i.test(r.raw));
    return { headers: [...body.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)].map((m) => cellText(m[1])), rows: trs.map((r) => r.cells), raw: trs.map((r) => r.raw) };
  }).filter((t) => t.headers.length || t.rows.length);
}

// Portal yurt debt row → dekont state. key = assessment id (stable; the ctlNN input names shift when a new debt is added).
// doc = the uploaded receipt (portal allows one per debt; once uploaded the file input becomes a "Belge Detayı" link).
export type DebtDekont = { key: string; field: string | null; doc: string | null };
export function debtDekont(raw: string): DebtDekont {
  const field = /<input[^>]*type="file"[^>]*>/i.exec(raw)?.[0].match(/name="([^"]*)"/)?.[1] ?? null;
  const key = /assessment-detail\.aspx\?id=(\d+)/.exec(raw)?.[1] ?? field ?? '';
  return { key, field, doc: /document-detail-embed\.aspx\?id=(\d+)/.exec(raw)?.[1] ?? null };
}

// The slice of a page under one <h3> heading, up to the next <h3>.
export function section(html: string, title: string) {
  const i = html.indexOf(title);
  if (i < 0) return '';
  const j = html.indexOf('<h3', i);
  return html.slice(i, j < 0 ? undefined : j);
}

// Selected value of every <select> (WebForms posts them back with the form; first option if none is marked).
export function selectValues(html: string) {
  const out: Record<string, string> = {};
  for (const [, attrs, body] of html.matchAll(/<select([^>]*)>([\s\S]*?)<\/select>/gi)) {
    const name = /name="([^"]*)"/.exec(attrs)?.[1];
    const opt = /<option[^>]*selected[^>]*>/i.exec(body)?.[0] ?? /<option[^>]*>/i.exec(body)?.[0];
    const v = opt && /value="([^"]*)"/.exec(opt)?.[1];
    if (name && v != null) out[name] = unescapeHtml(v);
  }
  return out;
}

// takvim.sis.itu.edu.tr academic calendar: one <h4> title per <table>; rows [event, date, "N gün kaldı|geçti" | "Devam ediyor…"],
// with in-table section rows like ["Güz Dönemi", "Tarih", "Kalan Gün"].
export type CalRow = { section: string; event: string; date: string; left: string; past: boolean };
export function parseCalendar(html: string): { title: string; rows: CalRow[] }[] {
  const titles = [...html.matchAll(/<h4[^>]*>([\s\S]*?)<\/h4>/gi)].map((m) => cellText(m[1]));
  return parseTables(html).map((t, i) => {
    let section = '';
    const rows: CalRow[] = [];
    for (const [event, date = '', left = ''] of t.rows) {
      if (date === 'Tarih') { section = event; continue; }
      rows.push({ section, event, date, left, past: /geçti/.test(left) });
    }
    return { title: titles[i] ?? '', rows };
  }).filter((t) => t.rows.length);
}

export type Course = { path: string; code: string; label: string };
// kind = Ninova's row icon token (ikon-<kind>.png): pdf, word, excel, ppt, zip, html, jpg, klasor… → file type/extension.
export type NinovaFile = { href: string; name: string; size: string; date: string; kind?: string };

// Left menu of /Kampus1: <strong>BLG 223E</strong> … <a href="/Sinif/{dersId}.{sinifId}">CRN: 12472</a>
export function parseCourses(html: string): Course[] {
  const seen = new Set<string>(), out: Course[] = [];
  let code = '';
  for (const m of html.matchAll(/<strong>([\s\S]*?)<\/strong>|<a[^>]*href="(\/Sinif\/\d+\.\d+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    if (m[1] !== undefined) code = cellText(m[1]);
    else if (!seen.has(m[2])) { seen.add(m[2]); out.push({ path: m[2], code, label: cellText(m[3]) }); }
  }
  return out;
}

// Rows of a DersDosyalari listing: <tr><td><img …><a href="…?g{id}">name</a></td><td>size</td><td>date</td></tr>
export function parseFiles(html: string): NinovaFile[] {
  return [...html.matchAll(/<tr[\s\S]*?<\/tr>/g)].flatMap(([tr]) => {
    const a = /<a[^>]*href="([^"]*\?g\d+)"[^>]*>([\s\S]*?)<\/a>/.exec(tr);
    if (!a) return [];
    const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => cellText(x[1]));
    const kind = /\/ds\/(?:ikon-)?([a-z0-9]+)\.png/i.exec(tr)?.[1]?.toLowerCase().replace(/^folder$/, 'klasor'); // folders use /images/ds/folder.png
    return [{ href: unescapeHtml(a[1]), name: cellText(a[2]), size: td[1] ?? '', date: td[2] ?? '', kind }];
  });
}


// Kampüs Kart home page (kampuskart.itu.edu.tr, Utarit): card no, "LABEL:" → value rows, and the top-up form's fields.
export type Kart = { cardNo: string; rows: [string, string][]; form: Record<string, string> };
export function parseKart(html: string): Kart {
  const cardNo = cellText(/KART NO([\s\S]*?)<\/span>/.exec(html)?.[1] ?? '');
  const rows = [...html.matchAll(/<td[^>]*>\s*([^<]*?):\s*<\/td>\s*<td[^>]*>\s*([^<]*?)\s*<\/td>/g)]
    .map((m) => [cellText(m[1]), cellText(m[2])] as [string, string]);
  const formHtml = /<form[^>]*id="FORM_PARA_YUKLEME"[\s\S]*?<\/form>/.exec(html)?.[0] ?? '';
  return { cardNo, rows, form: hiddenFields(formHtml) };
}

// Top-up amount as typed: "150", "150,5" or "150.50" → 150.5; anything else (e.g. "1.000", which reads as 1 TL) → NaN.
export const parseTL = (s: string) => (/^\d+([.,]\d{1,2})?$/.test(s.trim()) ? parseFloat(s.trim().replace(',', '.')) : NaN);

// Ninova dates: "30 Eylül 2026 19:16" → epoch ms (0 if unparseable), for sorting threads across courses.
const AYLAR = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
export function trDate(s: string): number {
  const m = /(\d{1,2})\s+(\S+)\s+(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(s);
  const mon = m ? AYLAR.indexOf(m[2].toLocaleLowerCase('tr')) : -1;
  return m && mon >= 0 ? new Date(+m[3], mon, +m[1], +(m[4] ?? 0), +(m[5] ?? 0)).getTime() : 0;
}

// Links inside parsed text are wrapped as \u0001label\u0002url\u0003. Those control characters are stripped from the
// HTML first, so any label or URL (brackets, parentheses, spaces…) survives intact; splitLinks turns them back into links.
const [LO, LM, LC] = ['\u0001', '\u0002', '\u0003'];
const stripMarks = (s: string) => s.replace(/[\u0001-\u0003]/g, '');
const SAFE_URL = /^(https?:\/\/|mailto:)\S+$/i;

// HTML fragment → plain text keeping paragraph/line breaks. links: keep <a href> targets (thread bodies).
const textOf = (h: string, links = false) => {
  const found: string[] = [];
  const out = unescapeHtml(stripMarks(h).replace(/<a\b[^>]*?\shref\s*=\s*(["'])([\s\S]*?)\1[^>]*>([\s\S]*?)<\/a>/gi, (_, _q, href: string, label: string) => {
    const url = stripMarks(unescapeHtml(href.replace(/\s+/g, ''))); // Ninova wraps long hrefs with spaces
    const text = stripMarks(unescapeHtml(label.replace(/<[^>]+>/g, ''))).replace(/\s+/g, ' ').trim();
    if (!links || !SAFE_URL.test(url)) return label;
    found.push(LO + (!text || text.replace(/\s/g, '') === url ? url : text) + LM + url + LC); // wrapped URL label → show it whole
    return `${LO}${found.length - 1}${LC}`; // placeholder: keeps the link out of the unescape/whitespace passes below
  }).replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*/gi, '\n').replace(/<[^>]+>/g, ''))
    .replace(/[ \t\r ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return out.replace(/\u0001(\d+)\u0003/g, (_, i) => found[+i]);
};

// Text → runs, tappable where there's a link: wrapped anchors first, then bare URLs, www. hosts and e-mails.
const BARE = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|[\w.+-]+@[\w-]+\.[\w.-]+)/gi;
const TRAIL = /[.,;:!?)\]}'"»]+$/; // sentence punctuation after a bare URL
export type Run = { text: string; href?: string };
function bareLinks(text: string): Run[] {
  const out: Run[] = [];
  let last = 0;
  for (const m of text.matchAll(BARE)) {
    let raw = m[0];
    // keep a closing ) that pairs with an ( inside the URL, e.g. wiki/Foo_(bar)
    const trail = TRAIL.exec(raw)?.[0] ?? '';
    let cut = trail.length;
    if (cut && trail.startsWith(')') && (raw.match(/\(/g)?.length ?? 0) >= (raw.match(/\)/g)?.length ?? 0)) cut = trail.length - 1;
    raw = raw.slice(0, raw.length - cut);
    if (m.index! > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: raw, href: raw.includes('@') && !raw.includes('/') ? `mailto:${raw}` : /^https?:/i.test(raw) ? raw : `https://${raw}` });
    last = m.index! + raw.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
export function splitLinks(text: string): Run[] {
  const out: Run[] = [];
  let last = 0;
  for (const m of text.matchAll(/\u0001([^\u0002\u0003]*)\u0002([^\u0003]*)\u0003/g)) {
    out.push(...bareLinks(stripMarks(text.slice(last, m.index))), { text: m[1], href: m[2] });
    last = m.index! + m[0].length;
  }
  out.push(...bareLinks(stripMarks(text.slice(last))));
  return out;
}

// /Sinif/{c}/MesajPanosu: table gvMesajPanosuBasliklari, one row per thread (title link + preview | last author + date).
export type Thread = { href: string; title: string; preview: string; author: string; date: string };
export function parseBoard(html: string): Thread[] {
  const table = /id="ctl00_ContentPlaceHolder1_gvMesajPanosuBasliklari"[\s\S]*?<\/table>/.exec(html)?.[0] ?? '';
  return [...table.matchAll(/<tr>\s*<td>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/g)].flatMap(([, a, b]) => {
    const link = /<a href=['"]([^'"]*MesajPanosu\/\d+)['"]>([\s\S]*?)<\/a>/.exec(a);
    if (!link) return [];
    const [author = '', date = ''] = textOf(b).split('\n').filter(Boolean);
    return [{ href: link[1], title: textOf(link[2]), preview: textOf(a.slice(a.indexOf('</a>') + 4)), author, date }];
  });
}

// /Sinif/{c}/MesajPanosu/{id}: table.data, one row per post (author <br/> date | message HTML); the reply form row is skipped.
export type Post = { author: string; date: string; text: string };
export function parseThread(html: string): Post[] {
  const table = /<table class="data"[\s\S]*?<\/table>/.exec(html)?.[0] ?? '';
  return [...table.matchAll(/<tr>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/g)].flatMap(([, a, b]) => {
    if (/txtMesaj/.test(b)) return [];
    const [author = '', date = ''] = textOf(a).split('\n').filter(Boolean);
    return [{ author, date, text: textOf(b, true) }];
  });
}

// ─── ituhelper (pure) ────────────────────────────────────────────────────────────────────────────────────
// lessons.psv: crn|code|?|instructor|building|day(English)|time(HH:MM/HH:MM)|room|cap|enrolled|programs
const EN_DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };


// Rooms free *right now*: see emptyRooms (api).
export type FreeRoom = { room: string; freeUntil: string | null }; // freeUntil: next class start today, or null if no more classes today

export function freeRooms(lessons: string[][], building: string, now: Date): FreeRoom[] {
  const day = EN_DAY[now.getDay()];
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const slots = new Map<string, { from: number; to: number }[]>(); // room -> busy intervals today
  for (const [, , , , bld, d, time, room] of lessons) {
    if (bld !== building || d !== day || !room || room === '--' || !time?.includes('/')) continue;
    const [a, b] = time.split('/');
    (slots.get(room) ?? slots.set(room, []).get(room)!).push({ from: toMin(a), to: toMin(b) });
  }
  const out: FreeRoom[] = [];
  for (const [room, busy] of slots) {
    if (busy.some((s) => nowMin >= s.from && nowMin <= s.to)) continue; // in use now (end is HH:29/HH:59, inclusive)
    const next = busy.filter((s) => s.from > nowMin).sort((x, y) => x.from - y.from)[0];
    out.push({ room, freeUntil: next ? `${String(Math.floor(next.from / 60)).padStart(2, '0')}:${String(next.from % 60).padStart(2, '0')}` : null });
  }
  return out.sort((a, b) => a.room.localeCompare(b.room, undefined, { numeric: true }));
}


// "MAT 102 MIN DDveya MAT 102E MIN DD" → "MAT 102 (min DD) veya MAT 102E (min DD)": the source glues "veya"/"ve" onto grades.
export const prettyPrereq = (s: string) => s.replace(/MIN ([A-F]{2}\+?)/g, '(min $1)').replace(/(\d[A-Z]{0,2})(veya|ve)\b/g, '$1 $2').replace(/\)\s*(veya|ve)\b/g, ') $1 ')
  .replace(/\s+/g, ' ').trim();

// Prerequisite text → AND-groups of OR-alternatives: "(A veya B) ve C" → [[A, B], [C]]. "ve" binds weaker than "veya"
// in the catalog, so split on top-level " ve " and collect every course inside each part as an alternative.
export type Req = { code: string; min: string }; // min '' = no minimum grade given
export function prereqGroups(raw: string): Req[][] {
  const s = prettyPrereq(raw);
  const parts: string[] = [];
  let depth = 0, cur = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (depth === 0 && s.startsWith(' ve ', i)) { parts.push(cur); cur = ''; i += 3; continue; }
    cur += ch;
  }
  parts.push(cur);
  return parts.map((p) => [...p.matchAll(/([A-ZÇĞİÖŞÜ]{2,4} \d{3,4}[A-Z]{0,2})(?: \(min ([A-F]{2}\+?)\))?/g)].map(([, code, min]) => ({ code, min: min ?? '' })))
    .filter((g) => g.length);
}

// ─── course plans (itu-helper course_plans.txt) ──────────────────────────────────────────────────────────
// "# faculty / ## department / ### plan iteration" then one line per semester, cells joined by "=". Electives
// ("[Name*(A|B)]") are dropped. Only the newest iteration that has any course is kept per department; a blank
// line is an empty semester (keeps the column index).
export function parsePlans(text: string): Record<string, string[][]> {
  const out: Record<string, string[][]> = {};
  let dept = '', cur: string[][] | null = null;
  const flush = () => {
    while (cur && cur.length && !cur[cur.length - 1].length) cur.pop();
    if (dept && cur && cur.length) out[dept] = cur;
  };
  for (const raw of text.split('\n')) {
    const l = raw.trim();
    if (l.startsWith('###')) { flush(); cur = []; continue; }
    if (l.startsWith('#')) { flush(); cur = null; if (l.startsWith('## ')) dept = l.slice(3).trim(); continue; }
    if (cur) cur.push(l ? l.split('=').map((c) => c.trim()).filter((c) => c && !c.startsWith('[')) : []);
  }
  flush();
  return out;
}

// The student's program name (Kepler) → department key in the plans. Çift anadal words are ignored; best token overlap wins.
const planWords = (s: string) => new Set(s.toLocaleLowerCase('tr').replace(/çift\s*ana\s*dal|[^a-zçğıöşü0-9 ]/g, ' ').split(/\s+/).filter((w) => w && w !== 'çap'));
export function matchProgram(name: string, keys: string[]): string | null {
  const a = planWords(name);
  let best: string | null = null, top = 0.5; // below half overlap it is a different department
  for (const k of keys) {
    const b = planWords(k);
    const j = [...a].filter((w) => b.has(w)).length / new Set([...a, ...b]).size;
    if (j > top) { top = j; best = k; }
  }
  return best;
}

// Which departments to show first. ÇAP students (a program named ÇAP/çift anadal) see all their programs, main one first;
// anyone else with several programs (yatay geçiş) gets the current one (newest id) first and the old ones after it.
export function orderPrograms(ps: { id: number; name: string }[], keys: string[]) {
  const cap = ps.some((p) => /çap|çift\s*ana\s*dal/i.test(p.name));
  const keyed = [...ps].sort((a, b) => (cap ? a.id - b.id : b.id - a.id))
    .map((p) => matchProgram(p.name, keys)).filter((k): k is string => !!k);
  return { cap, mine: [...new Set(keyed)] };
}

// Plan → SVG: one column per semester, an arrow from each prerequisite to the course it unlocks (dashed = "one of these
// is enough"). Only courses in the plan are drawn. Nodes/edges carry data-* for the tap highlight in the WebView.
export type DiagramColors = { bg: string; box: string; line: string; text: string; accent: string; muted: string };
export function prereqSvg(sems: string[][], prereq: Record<string, string>, c: DiagramColors) {
  const W = 92, H = 28, GX = 52, GY = 12, TOP = 30, PAD = 12;
  const pos = new Map<string, { x: number; y: number }>();
  sems.forEach((col, i) => col.forEach((code, j) => pos.set(code, { x: PAD + i * (W + GX), y: TOP + j * (H + GY) })));
  const edges: string[] = [];
  for (const [code, to] of pos) {
    const raw = prereq[code];
    if (!raw || raw === 'Yok') continue;
    for (const g of prereqGroups(raw)) {
      const from = g.map((r) => r.code).filter((x) => pos.has(x) && x !== code);
      for (const f of from) {
        const a = pos.get(f)!, x1 = a.x + W, y1 = a.y + H / 2, x2 = to.x, y2 = to.y + H / 2, d = Math.max(20, Math.abs(x2 - x1) / 2);
        edges.push(`<path data-a="${f}" data-b="${code}" d="M${x1} ${y1}C${x1 + d} ${y1} ${x2 - d} ${y2} ${x2} ${y2}" fill="none" stroke="${c.accent}" stroke-width="1.5"${from.length > 1 ? ' stroke-dasharray="4 3"' : ''} opacity=".45"/>`);
      }
    }
  }
  const heads = sems.map((_, i) => `<text x="${PAD + i * (W + GX) + W / 2}" y="18" text-anchor="middle" font-size="11" fill="${c.muted}">${i + 1}. dönem</text>`).join('');
  const nodes = [...pos].map(([code, p]) => `<g data-c="${code}"><rect x="${p.x}" y="${p.y}" width="${W}" height="${H}" rx="8" fill="${c.box}" stroke="${c.line}"/><text x="${p.x + W / 2}" y="${p.y + H / 2 + 4}" text-anchor="middle" font-size="12" fill="${c.text}">${code}</text></g>`).join('');
  const w = PAD * 2 + sems.length * (W + GX) - GX, h = TOP + Math.max(0, ...sems.map((s) => s.length)) * (H + GY) + PAD;
  return { w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="sans-serif">${heads}${edges.join('')}${nodes}</svg>` };
}

// ─── gpa ─────────────────────────────────────────────────────────────────────────────────────────────────
// İTÜ letter grade → points (+ grades included). Shared by the GPA simulator and its test.
export const GRADE_POINTS: Record<string, number> = {
  AA: 4.0, 'BA+': 3.75, BA: 3.5, 'BB+': 3.25, BB: 3.0, 'CB+': 2.75, CB: 2.5, 'CC+': 2.25, CC: 2.0,
  'DC+': 1.75, DC: 1.5, 'DD+': 1.25, DD: 1.0, 'FD+': 0.5, FD: 0.5, FF: 0.0, VF: 0.0,
};
export const GRADES = Object.keys(GRADE_POINTS);

export type Planned = { credit: number; grade: string };

// Credits behind the cumulative GNO: every graded course in the graduation check list (its latest grade, FF/VF too).
// AkademikDurum.alinanKredi is only that term's credits, so it can't weight the GNO.
export function gradedCredits(list: { kredisiDec: number; harfNotu: string | null }[]) {
  return list.reduce((n, c) => n + (c.harfNotu && c.harfNotu in GRADE_POINTS && c.kredisiDec > 0 ? c.kredisiDec : 0), 0);
}

// New GNO after adding planned courses on top of the current GNO/credits.
// shortcut: treats every planned course as new credits; a retake (which replaces the old grade) is overcounted —
// upgrade by letting the user mark a row as a retake of an existing course and subtracting its old points/credits.
export function simulate(gno: number, credits: number, planned: Planned[]): number {
  let pts = gno * credits, cr = credits;
  for (const p of planned) {
    if (!(p.credit > 0) || !(p.grade in GRADE_POINTS)) continue;
    pts += GRADE_POINTS[p.grade] * p.credit;
    cr += p.credit;
  }
  return cr > 0 ? pts / cr : 0;
}

// ─── attendance ──────────────────────────────────────────────────────────────────────────────────────────
// Kepler attendance → numbers. Live 12-16: katilim "26 / 30 (%86.7)" = attended / hours held so far (yoklamaHaftaListe
// has exactly 30 hour slots). genelKatilim is NOT the student's own rate (%3.4 with 0 attended) — ignore it.
export type Att = { rate: number; attended: number; total: number; held: number; absent: number; left: number };
export type YoklamaHafta = { hafta: number; yoklamaSinifZamanListe: { yoklamaSaatListesi: unknown[] }[] };

// shortcut: assumes İTÜ's common %70 attendance rule (30% of term hours may be missed); some courses require more —
// upgrade if Kepler ever exposes the per-course limit.
export const MIN_RATE = 70;
// İTÜ terms are 14 teaching weeks; Kepler exposes no dates, so known exceptions are listed by donemKodu.
// shortcut: add a term here when the calendar shortens it.
const SHORT_TERMS: Record<string, number> = { '202710': 13 }; // 2026-27 Güz
export const termWeeks = (donemKodu: string | undefined) => SHORT_TERMS[donemKodu ?? ''] ?? 14;

export function attendance(katilim: string | null | undefined, haftalar: YoklamaHafta[] | null | undefined, weeks = 14): Att | null {
  const m = /(\d+)\s*\/\s*(\d+)/.exec(katilim ?? '');
  if (!m) return null;
  const attended = +m[1], held = +m[2];
  const perWeek = Math.max(0, ...(haftalar ?? []).map((h) => h.yoklamaSinifZamanListe.reduce((n, z) => n + z.yoklamaSaatListesi.length, 0)));
  const total = Math.max(held, perWeek * weeks);
  const absent = Math.max(0, held - attended);
  return { rate: held ? (attended / held) * 100 : 100, attended, total, held, absent, left: Math.floor(total * (1 - MIN_RATE / 100)) - absent };
}

// ─── boardView ───────────────────────────────────────────────────────────────────────────────────────────
// Message board organising: search, course/unread filters, sort modes and "new since you last opened it". Pure, tested
// by scripts/test-board.mjs.
export type SortMode = 'new' | 'old' | 'course' | 'title';
export const SORTS: { key: SortMode; label: string; icon: string }[] = [
  { key: 'new', label: 'Son etkinlik', icon: 'sort-clock-descending-outline' },
  { key: 'old', label: 'En eski', icon: 'sort-clock-ascending-outline' },
  { key: 'course', label: 'Derse göre', icon: 'format-list-group' },
  { key: 'title', label: 'Başlık (A-Z)', icon: 'sort-alphabetical-ascending' },
];
export type Seen = Record<string, number>; // thread href → last-activity time the user has seen
type T = { href: string; title: string; author: string; code: string; ts: number; preview?: string };
export type Group<X> = { title: string | null; items: (X & { isNew: boolean })[] };

// Case- and accent-insensitive Turkish matching: "ogrenci" finds "Öğrenci", "isik" finds "IŞIK".
export const fold = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
const byTitle = (a: T, b: T) => a.title.localeCompare(b.title, 'tr', { sensitivity: 'base' });

export function organize<X extends T>(threads: X[], seen: Seen, o: { q: string; course: string | null; unread: boolean; sort: SortMode }): Group<X>[] {
  const words = fold(o.q).split(/\s+/).filter(Boolean);
  const items = threads.map((t) => ({ ...t, isNew: (seen[t.href] ?? 0) < t.ts }))
    .filter((t) => (!o.course || t.code === o.course) && (!o.unread || t.isNew)
      && words.every((w) => fold(`${t.title} ${t.author} ${t.code} ${t.preview ?? ''}`).includes(w)));
  if (o.sort === 'title') return [{ title: null, items: items.sort(byTitle) }];
  items.sort((a, b) => (o.sort === 'old' ? a.ts - b.ts : b.ts - a.ts) || byTitle(a, b));
  if (o.sort !== 'course') return [{ title: null, items }];
  const groups = new Map<string, Group<X>>();
  for (const t of items) (groups.get(t.code) ?? groups.set(t.code, { title: t.code, items: [] }).get(t.code)!).items.push(t);
  return [...groups.values()].sort((a, b) => a.title!.localeCompare(b.title!, 'tr'));
}

// Course chips: every course with threads, alphabetical, with total and unread counts.
export function courseCounts(threads: T[], seen: Seen) {
  const m = new Map<string, { code: string; total: number; unread: number }>();
  for (const t of threads) {
    const c = m.get(t.code) ?? m.set(t.code, { code: t.code, total: 0, unread: 0 }).get(t.code)!;
    c.total++; if ((seen[t.href] ?? 0) < t.ts) c.unread++;
  }
  return [...m.values()].sort((a, b) => a.code.localeCompare(b.code, 'tr'));
}

// First run: everything already on the board counts as seen, so only later activity is "new".
export const seedSeen = (threads: T[], seen: Seen | null): Seen =>
  seen ?? Object.fromEntries(threads.map((t) => [t.href, t.ts]));

// Forget threads that are gone (finished terms) so the record doesn't grow forever. Only when every board loaded and
// something came back: an empty or partial load would wipe the record and make every old thread look new.
export function pruneSeen(seen: Seen, threads: T[], failed: string[]): Seen {
  if (failed.length || !threads.length) return seen;
  const live = new Set(threads.map((t) => t.href));
  return Object.fromEntries(Object.entries(seen).filter(([h]) => live.has(h)));
}

// ─── foodIcons ───────────────────────────────────────────────────────────────────────────────────────────
// Dish → MaterialCommunityIcons name. Built from every dish on the ITU menu from 2026-12-14 on (162 dishes,
// scripts/fixtures/foods.json); `node scripts/test-food-icons.mjs` checks each one hits a keyword rule.
// Order matters: first match wins, so specific dishes come before broad words (kızartma before elma, mantı before etli…).
export const FOOD_RULES: [RegExp, string][] = [
  // drinks
  [/ayran/, 'cup'],
  [/(^|\s)kola(\s|$)|soda|gazoz/, 'bottle-soda-classic'],
  [/limonata/, 'cup-water'],
  [/şalgam|meyve suyu|suyu$/, 'bottle-tonic-outline'],
  // soups
  [/çorba/, 'pot-steam'],
  // garnish
  [/kızartma/, 'french-fries'],
  [/püre/, 'bowl-outline'],
  [/risotto/, 'rice'],
  // desserts
  [/kek/, 'muffin'],
  // No cake-* icons: every MDI cake glyph carries a birthday candle.
  [/browni|pasta(sı)?$/, 'cookie'],
  [/tiramisu/, 'spoon-sugar'],
  [/muhallebi|sütlaç|zerde|pelte|krem şokola|puding|kazandibi/, 'spoon-sugar'],
  [/helva/, 'peanut-outline'],
  [/tulumba|lokma|şekerpare|kadayıf|burma|şöbiyet|kıbrıs|pembe sultan|baklava|revani|tatlı/, 'cupcake'],
  // fruit
  [/^elma$/, 'food-apple'],
  [/armut/, 'fruit-pear'],
  [/mandalina|portakal|greyfurt/, 'fruit-citrus'],
  [/üzüm/, 'fruit-grapes'],
  [/karpuz|kavun|muz|meyve/, 'fruit-cherries'],
  // cold sides
  [/turşu/, 'chili-mild'],
  [/salata|tarator|piyaz|kereviz|söğüş/, 'leaf'],
  [/^yoğurt$|mısırlı yoğurt|cacık|haydari/, 'bowl-outline'],
  // mains & sides
  [/mantı/, 'noodles'],
  [/makarna|erişte|spagetti|noodle/, 'pasta'],
  [/pilav|bulgur|pirinç$/, 'rice'],
  [/börek|böreğ|milföy|poğaça/, 'food-croissant'],
  [/graten|fırın peynir/, 'cheese'],
  [/hamburger/, 'hamburger'],
  [/dürüm|tantuni|döner|wrap/, 'taco'],
  [/falafel/, 'seed'],
  [/piliç|tavuk|hindi/, 'food-drumstick'],
  [/balık|hamsi|levrek|somon/, 'fish'],
  [/köfte|kebab|kebap|tava$|strogonof|şinitzel|biftek|kavurma|rosto/, 'food-steak'],
  [/kıymalı|etli/, 'pot-mix'],
  [/mantar/, 'mushroom-outline'],
  [/pilaki|fasulye|nohut|barbunya|börülce|mercimek|maş|bezelye/, 'seed-outline'],
  [/ıspanak|kabak|pırasa|lahana|karnabahar|bamya|enginar|türlü|güveç|sebze|patates|brokoli|patlıcan|dolma|sarma/, 'carrot'],
];

const BY_TYPE: [RegExp, string][] = [
  [/çorba/, 'pot-steam'], [/vegan|vejetaryen/, 'sprout'], [/ana yemek/, 'food-variant'],
  [/garnitür/, 'bowl-outline'], [/yan yemek/, 'bowl-mix-outline'], [/tatlı|salata|meyve|içecek/, 'cupcake'],
];

const norm = (s: string) => s.toLocaleLowerCase('tr').replace(/\s+/g, ' ').replace(/\(.*?\)/g, '').trim();

export function foodIcon(type: string, name: string): string {
  const n = norm(name), t = norm(type);
  return FOOD_RULES.find(([re]) => re.test(n))?.[1] ?? BY_TYPE.find(([re]) => re.test(t))?.[1] ?? 'food-outline';
}

// ─── notifyState ─────────────────────────────────────────────────────────────────────────────────────────
// What the background check announces. Pure (no RN imports), tested by scripts/test-notify.mjs.
// Keys are "<source>:<id>" (n = ITU notifications, o = Ninova assignments, g = Kepler grades). Each source gets its own
// baseline the first time it loads, so a source that failed on the first run doesn't later announce everything it had.
export type Item = [key: string, title: string, body: string];
export type State = { seen: string[]; base?: string[] };

const src = (k: string) => k.split(':')[0];

export function diff(state: State | null, items: Item[], ok: string[]): { say: Item[]; next: State } {
  const seen = new Set(state?.seen ?? []);
  // State saved before per-source baselines: a source counts as baselined if any of its keys was recorded.
  const base = new Set(state?.base ?? [...seen].map(src));
  const say = items.filter(([k]) => !seen.has(k) && base.has(src(k)));
  for (const [k] of items) seen.add(k);
  return { say, next: { seen: [...seen].slice(-2000), base: [...new Set([...base, ...ok])] } };
}

// ─── deadline reminders: skip assignments already uploaded ────────────────────────────────────────────────
// GetNinovaSinif lists uploaded assignments too and says nothing about it, so the Ninova assignment page is the only
// source: an uploaded one has the "download your files" link (lbOdevDosyalar), an open one doesn't (same mark as downloadSubmitted).
// Safe default: only a real (WebForms) page with the mark counts. Login/error/empty/odd pages are "unknown" and the reminder stays.
export const submittedOnPage = (html: string) => /<form[\s>]/i.test(html) && /lbOdevDosyalar/.test(html);

// Per assignment id: done = seen uploaded (never asked again), at = last time the page was asked (also after a failure).
export type Checked = Record<string, { done?: boolean; at: number }>;
type OdevRef = { OdevId: number; OdevTeslimBitis: string };
const remindAt = (o: OdevRef) => +parseDate(o.OdevTeslimBitis) - 864e5;

// Assignments whose page is worth a request now: the reminder hasn't fired yet but will within `ahead` ms, it isn't
// known uploaded, and it wasn't asked within `every` ms (a failed try counts, so a broken login isn't retried every run).
export const odevToCheck = <T extends OdevRef>(odevler: T[], chk: Checked, now: number, ahead: number, every: number) =>
  odevler.filter((o) => {
    const at = remindAt(o), c = chk[o.OdevId];
    return at > now && at - now <= ahead && !c?.done && !(c && now - c.at < every);
  });

// Reminders to keep scheduled: everything not known to be uploaded.
export const odevOpen = <T extends OdevRef>(odevler: T[], chk: Checked) => odevler.filter((o) => !chk[o.OdevId]?.done);

// Forget assignments that left the list.
export const pruneChecked = (chk: Checked, odevler: OdevRef[]): Checked => {
  const ids = new Set(odevler.map((o) => String(o.OdevId)));
  return Object.fromEntries(Object.entries(chk).filter(([id]) => ids.has(id)));
};

// ─── ninova upload: several files (Muhlis Anıl Özkan) ────────────────────────────────────────────────────────
// Pre-flight checks for Ninova submissions; files are placed on the form's file rows in order.
// Ninova OdevGonder: one file input per accepted file type (gvOdevDosyaTipleri rows). A row's text lists its allowed
// extensions as "*.pdf". Returns the rows in page order; empty when the form is closed.
export type UploadRow = { field: string; label: string; exts: string[] };
export function parseUploadRows(html: string): UploadRow[] {
  const rows: UploadRow[] = [];
  for (const [, body] of html.matchAll(/<tr[^>]*>((?:(?!<\/tr>)[\s\S])*?type="file"(?:(?!<\/tr>)[\s\S])*?)<\/tr>/gi)) {
    const field = /<input[^>]*type="file"[^>]*name="([^"]+)"|<input[^>]*name="([^"]+)"[^>]*type="file"/i.exec(body);
    if (!field) continue;
    const text = cellText(body);
    rows.push({ field: field[1] ?? field[2], label: text.replace(/\s*\*\..*/, '').trim(),
      exts: [...text.matchAll(/\*\.(\w+)/g)].map((m) => m[1].toLowerCase()) });
  }
  return rows;
}

export const MAX_TOTAL = 50 * 1024 * 1024; // Ninova: 50 MB per submission
export type PickedFile = { uri: string; name: string; mimeType?: string; size?: number };

export const extOf = (name: string) => /\.([^.\\/]+)$/.exec(name)?.[1].toLowerCase() ?? '';
export const isPdfHead = (b: Uint8Array) => b.length >= 5 && String.fromCharCode(...b.subarray(0, 5)) === '%PDF-';

// Throws a user-facing (Turkish) error; otherwise returns one {row, file} pair per file, in pick order.
export function planUpload(rows: UploadRow[], files: PickedFile[]) {
  if (!rows.length) throw new Error('Bu ödeve yükleme kapalı');
  if (!files.length) throw new Error('Dosya seçilmedi');
  if (files.length > rows.length) throw new Error(`Bu ödev en çok ${rows.length} dosya kabul ediyor, ${files.length} seçtin`);
  let total = 0;
  const plan = files.map((file, i) => {
    const row = rows[i];
    const ext = extOf(file.name);
    if (row.exts.length && !row.exts.includes(ext)) {
      throw new Error(`${file.name}: ${i + 1}. satır yalnız ${row.exts.map((e) => '.' + e).join(', ')} kabul ediyor`);
    }
    if (file.size === 0) throw new Error(`${file.name} boş`);
    total += file.size ?? 0;
    return { row, file };
  });
  if (total > MAX_TOTAL) throw new Error('Dosyaların toplamı 50 MB sınırını aşıyor');
  return plan;
}

// What another app handed over with "Paylaş", as files ready to upload. Shared text and links (no copied file) are dropped, and so
// is anything that isn't a content: address (a file: one could point into our own storage). Android builds these URIs as
// "file:/data/…"; some apps give a name without its extension, which Ninova would refuse.
const OOXML = 'application/vnd.openxmlformats-officedocument.';
const EXT_OF: Record<string, string> = {
  'application/pdf': 'pdf', 'application/zip': 'zip', 'application/x-zip-compressed': 'zip', 'application/vnd.rar': 'rar', 'application/x-rar-compressed': 'rar',
  'application/msword': 'doc', 'application/vnd.ms-excel': 'xls', 'application/vnd.ms-powerpoint': 'ppt',
  [`${OOXML}wordprocessingml.document`]: 'docx', [`${OOXML}spreadsheetml.sheet`]: 'xlsx', [`${OOXML}presentationml.presentation`]: 'pptx',
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/gif': 'gif',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/x-matroska': 'mkv', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a',
};
export type Shared = { value: string; contentUri?: string | null; originalName?: string | null; contentMimeType?: string | null };
export const sharedFiles = (ps: Shared[]): PickedFile[] => ps.filter((p) => p.contentUri && p.value.startsWith('content:')).map((p) => {
  const mimeType = p.contentMimeType ?? undefined, name = p.originalName || 'dosya', ext = EXT_OF[mimeType ?? ''];
  return { uri: p.contentUri!.replace(/^file:\/+/, 'file:///'), name: ext && !extOf(name) ? `${name}.${ext}` : name, mimeType };
});
// The dorm portal takes one photo or PDF at a time.
export const isDocument = (files: PickedFile[]) => files.length === 1 && (/^image\/|^application\/pdf$/.test(files[0].mimeType ?? '') || ['pdf', 'jpg', 'jpeg', 'png'].includes(extOf(files[0].name)));

// A file as a FormData part. Expo's fetch (the global one since SDK 58) rejects React Native's { uri } parts, so hand it the bytes.
export const filePart = (f: { name: string; mimeType?: string }, bytes: () => Promise<Uint8Array>) =>
  ({ name: f.name, type: f.mimeType ?? 'application/octet-stream', bytes });

// A ".pdf" that isn't a PDF is what Ninova rejects with no explanation; check the signature locally.
export const pdfHeadError = (name: string, head: Uint8Array) =>
  extOf(name) === 'pdf' && !isPdfHead(head) ? `${name} geçerli bir PDF değil (%PDF- imzası yok)` : null;

// ─── ninova assignment details ────────────────────────────────────────────────────────────────────────
// The instructor's description is rich text from Ninova (or plain text); render it as a small themed page. Scripts, frames,
// inline handlers and javascript: links are stripped (the WebView also runs under a CSP that forbids scripts).
const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function cleanDescription(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (!/<\/?[a-z][^>]*>/i.test(s)) // plain text: keep line breaks, make bare links tappable
    return escHtml(s).replace(/\r?\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
  return s.replace(/<(script|style|iframe|object|embed|form)\b[\s\S]*?<\/\1\s*>/gi, '').replace(/<\/?(script|style|iframe|object|embed|link|meta|base)\b[^>]*>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=$2#$2');
}

export type UploadSlot = { label: string; exts: string[] };
// Ninova's assignment page (/Sinif/{id}/Odev/{id}): "Ödev Açıklaması" (rich text, ends where the optional download panel,
// the first data table or the next heading starts) and the "İstenen Dosyalar" table (gvOdevDosyaTipleri: label + "*.pdf;*.png;").
// That table stays on the page after the deadline, unlike the upload form.
export function parseOdevPage(html: string): { description: string; slots: UploadSlot[] } {
  const d = /Ödev Açıklaması<\/span>\s*<span class="data_field">([\s\S]*?)<\/span>\s*(?=<div id="ctl00_ContentPlaceHolder1_pnOdevIndir"|<table[^>]*class="data"|<br\s*\/?>\s*<h2|<h2)/i.exec(html);
  const t = /<table[^>]*id="ctl00_ContentPlaceHolder1_gvOdevDosyaTipleri"[^>]*>([\s\S]*?)<\/table>/i.exec(html);
  const slots: UploadSlot[] = [];
  for (const [, row] of (t?.[1] ?? '').matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => cellText(m[1]));
    if (cells.length >= 2) slots.push({ label: cells[0], exts: [...cells[1].matchAll(/\*\.(\w+)/g)].map((m) => m[1].toLowerCase()) });
  }
  return { description: d?.[1].trim() ?? '', slots };
}
export type OdevColors = { bg: string; text: string; muted: string; accent: string; line: string; chip: string };
// slots: null = could not be read, [] = the submission form is closed / defines no file types.
export function odevHtml(title: string, deadline: string, description: string, slots: UploadSlot[] | null, c: OdevColors) {
  const desc = cleanDescription(description);
  const rows = slots === null ? '<p class="m">Dosya bilgisi alınamadı.</p>'
    : !slots.length ? '<p class="m">Yükleme formu kapalı ya da bu ödev için dosya tipi tanımlı değil (süre dolmuş olabilir).</p>'
    : `<table>${slots.map((s, i) => `<tr><td>${i + 1}</td><td>${escHtml(s.label || 'Dosya')}</td><td>${s.exts.length ? s.exts.map((e) => `<span class="t">.${escHtml(e)}</span>`).join(' ') : '<span class="t">her tür</span>'}</td></tr>`).join('')}</table>`;
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline'">
<style>body{margin:0;padding:16px;background:${c.bg};color:${c.text};font:16px/1.5 sans-serif;word-wrap:break-word}
h1{font-size:20px;margin:0 0 2px}h2{font-size:14px;margin:24px 0 8px;color:${c.muted};text-transform:uppercase;letter-spacing:.06em}
a{color:${c.accent}}img{max-width:100%;height:auto}
/* The instructor's editor bakes colours into the HTML (color:#000, white backgrounds); on the dark theme that is unreadable. */
.d *{color:inherit!important;background:transparent!important;background-color:transparent!important}.d a{color:${c.accent}!important}.m{color:${c.muted}}pre,code{white-space:pre-wrap}
table{width:100%;border-collapse:collapse}td{padding:8px 6px;border-top:1px solid ${c.line};vertical-align:top}td:first-child{color:${c.muted};width:1.5em}
.t{display:inline-block;background:${c.chip};border-radius:8px;padding:1px 8px;font-size:14px}</style>
<h1>${escHtml(title)}</h1><div class="m">${escHtml(deadline)}</div>
<h2>Açıklama</h2>${desc ? `<div class="d">${desc}</div>` : '<p class="m">Açıklama yok.</p>'}
<h2>Yüklenmesi istenen dosyalar</h2>${rows}`;
}

// ─── exam seat (Muhlis Anıl Özkan) ───────────────────────────────────────────────────────────────────────────
// Exam hall lists published as PDFs on department sites: find a student number, read hall + seat order.
//
// shortcut: a minimal text extractor, not a PDF renderer. It reads the page content streams' Tj/TJ strings
// (literal and hex) in file order. PDFs whose fonts use glyph-id encodings (Type0 / Identity-H subsets, common for
// Word/Excel exports) come out unreadable; extractText then yields no digits and the screen says so.

export type Seat = { page: number; building: string; room: string; order: number | null };
const latin1 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };

function unescapeLiteral(s: string) {
  return s.replace(/\\(?:([0-7]{1,3})|(\r\n|[\n\r])|(.))/gs, (_, oct, nl, c) =>
    oct ? String.fromCharCode(parseInt(oct, 8) & 255) : nl ? '' : ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' } as Record<string, string>)[c] ?? c);
}
const hexString = (h: string) => {
  const x = h.replace(/\s+/g, ''), pairs = (x.length % 2 ? x + '0' : x).match(/../g) ?? [];
  return pairs.map((p) => String.fromCharCode(parseInt(p, 16))).join('');
};

// Text of one decoded content stream: strings joined by spaces, newline at positioning operators.
export function contentText(c: string): string {
  let out = '';
  const re = /\[((?:[^\]\\]|\\.)*)\]\s*TJ|\(((?:[^()\\]|\\.)*)\)\s*(?:Tj|'|")|<([0-9A-Fa-f\s]*)>\s*Tj|\b(?:T\*|Td|TD|Tm|ET)\b/gs;
  for (const m of c.matchAll(re)) {
    if (m[1] !== undefined) { // TJ array: gaps wider than a space split words, strings join otherwise
      for (const t of m[1].matchAll(/\(((?:[^()\\]|\\.)*)\)|<([0-9A-Fa-f\s]*)>|(-?\d+(?:\.\d+)?)/gs)) {
        if (t[1] !== undefined) out += unescapeLiteral(t[1]);
        else if (t[2] !== undefined) out += hexString(t[2]);
        else if (+t[3] < -200) out += ' ';
      }
      out += ' ';
    } else if (m[2] !== undefined) out += unescapeLiteral(m[2]) + ' ';
    else if (m[3] !== undefined) out += hexString(m[3]) + ' ';
    else out += '\n';
  }
  return out;
}

// One text chunk per content stream that has text (≈ one per page, in file order).
// `inflate` decodes FlateDecode streams (fflate's unzlibSync in the app, node:zlib in tests): logic.ts stays import-free.
export function pdfPages(bytes: Uint8Array, inflate: (b: Uint8Array) => Uint8Array): string[] {
  const raw = latin1(bytes), pages: string[] = [];
  for (const m of raw.matchAll(/<<((?:(?!>>\s*stream)[\s\S])*?)>>\s*stream\r?\n/g)) {
    const dict = m[1], start = m.index! + m[0].length;
    if (/\/Subtype\s*\/(?:Image|Form|Type1C|CIDFontType0C|OpenType)|\/Type\s*\/(?:XRef|ObjStm|Metadata)/.test(dict)) continue;
    const end = raw.indexOf('endstream', start);
    if (end < 0) continue;
    let data = bytes.subarray(start, end);
    if (/\/FlateDecode/.test(dict)) { try { data = inflate(data); } catch { continue; } }
    else if (/\/Filter/.test(dict)) continue;
    const c = latin1(data);
    if (!/\bBT\b/.test(c)) continue;
    const text = contentText(c);
    if (text.trim()) pages.push(text);
  }
  return pages;
}

// Hall header is printed per page ("Building: Mühendislik (MED)", "Classroom: A14" / "Bina:", "Derslik:", "Salon:").
// A page that has the number but no header (hall continues over several pages) inherits the last header seen.
export function findSeats(pages: string[], no: string): Seat[] {
  const seats: Seat[] = [];
  let building = '', room = '';
  pages.forEach((text, i) => {
    const b = /(?:Building|Bina)\s*:\s*([^\n]+)/i.exec(text), r = /(?:Classroom|Derslik|Salon|Room)\s*:\s*([^\n]+)/i.exec(text);
    if (b) building = b[1].replace(/\s+/g, ' ').trim();
    if (r) room = r[1].replace(/\s+/g, ' ').trim();
    const tokens = text.split(/\s+/).filter(Boolean);
    const at = tokens.indexOf(no);
    if (at < 0) return;
    const prev = /^(\d{1,4})\.?$/.exec(tokens[at - 1] ?? '');
    seats.push({ page: i + 1, building: building.replace(/\s*\(([A-ZÇĞİÖŞÜ]{2,6})\)\s*$/, ' ($1)'), room, order: prev ? +prev[1] : null });
  });
  return seats;
}

export const hasDigits = (pages: string[]) => pages.some((p) => /\d{5,}/.test(p));
export const validNo = (s: string) => /^\d{9}$/.test(s.trim());

// Hall PDFs on department sites only (never the login hosts); the PDF link may be one level down an announcement page.
const LOGIN_HOSTS = new Set(['ninova.itu.edu.tr', 'obs.itu.edu.tr', 'girisv3.itu.edu.tr', 'portal.itu.edu.tr', 'kepler-beta.itu.edu.tr', 'mail.itu.edu.tr']);
export function allowedUrl(u: string): URL | null {
  try {
    const url = new URL(u.trim());
    const h = url.hostname.toLowerCase();
    return url.protocol === 'https:' && (h === 'itu.edu.tr' || h.endsWith('.itu.edu.tr')) && !LOGIN_HOSTS.has(h) ? url : null;
  } catch { return null; }
}
export function pdfLinks(html: string, base: string, max = 8): string[] {
  const out: string[] = [];
  for (const [, h] of html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)) {
    try {
      const u = new URL(h.replace(/&amp;/g, '&'), base).href;
      if (/\.pdf(\?|#|$)/i.test(u) && allowedUrl(u) && !out.includes(u)) out.push(u);
    } catch { /* bad href */ }
  }
  return out.slice(0, max);
}

// ─── ring tracking (Muhlis Anıl Özkan) ───────────────────────────────────────────────────────────────────────
// Ring tracking math: snap GPS fixes to the campus loop, glide between fixes, ETA to the next stops. Pure, no React.
// Route data: src/ringRoute.json (OpenStreetMap contributors, ODbL, simplified).
export type LatLng = [number, number];
export type Stop = { ad: string; enlem: number; boylam: number };
export type RouteData = { hat: LatLng[]; duraklar: Stop[] };
export type Route = { xy: [number, number][]; bas: number[]; uz: number[]; yon: number[]; L: number };
export type Net = { routes: Route[]; stopS: Record<string, number[]>[]; stops: Stop[]; cos: number };
type Cand = { d: number; s: number; k: number };
export type Fix = { t: number; lat: number; lon: number; speed: number }; // t seconds, speed km/h
export type Tracked = {
  matched: boolean; h: number; s: number; dev: number; lat: number; lon: number; // s: metres along the loop (mod L)
  t: number; speed: number; avg: number; // speed: last reported m/s, avg: moving average of moving samples
};
export type TrackState = { h: number; s: number; t: number; lost: number; heading: number | null; hist: { t: number; x: number; y: number }[]; speeds: number[] };
export type Eta = { ad: string; m: number; sn: number };

export const LIMIT = 40;        // farther than this from the line: show the raw fix
export const BACK = 30;         // GPS jitter this far backwards is ignored (position stays)
export const AHEAD_FIXED = 60;  // allowed progress between fixes: this + AHEAD_SPEED * dt
export const AHEAD_SPEED = 16;
export const FORGET = 240;      // seconds without a fix: search the whole loop again
export const LOST_MAX = 3;
export const DIR_PENALTY = 30;  // metres added for a segment against the vehicle's heading
export const DEFAULT_SPEED = 6.25; // m/s (0.16 s/m)
const M = 111320;

// GetShuttlePositionList row → fix. LastUpdate is "/Date(ms)/" like every API date (t = 0 if it is missing).
export const vehicleFix = (v: { LastUpdate: string; Latitude: number; Longitude: number; Speed: number }): Fix =>
  ({ t: +parseDate(v.LastUpdate) / 1000, lat: v.Latitude, lon: v.Longitude, speed: v.Speed });

const rad = (d: number) => (d * Math.PI) / 180;
const angDiff = (a: number, b: number) => Math.abs(((a - b + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);

function makeRoute(xy: [number, number][]): Route {
  const N = xy.length, uz: number[] = [], yon: number[] = [], bas = [0];
  for (let k = 0; k < N; k++) {
    const [x1, y1] = xy[k], [x2, y2] = xy[(k + 1) % N];
    uz.push(Math.hypot(x2 - x1, y2 - y1)); yon.push(Math.atan2(x2 - x1, y2 - y1)); bas.push(bas[k] + uz[k]);
  }
  return { xy, uz, yon, bas, L: bas[N] };
}

export const toXY = (net: Pick<Net, 'cos'>, lat: number, lon: number): [number, number] => [lon * M * net.cos, lat * M];
export const toLatLng = (net: Pick<Net, 'cos'>, x: number, y: number): LatLng => [y / M, x / (M * net.cos)];

// Local minima of the distance to the line = one candidate per pass of the road (far segments are no candidates).
export function candidates(r: Route, x: number, y: number, limit = LIMIT): Cand[] {
  const N = r.xy.length, D: (Cand | null)[] = new Array(N).fill(null);
  for (let k = 0; k < N; k++) {
    const [x1, y1] = r.xy[k], [x2, y2] = r.xy[(k + 1) % N];
    if (x < Math.min(x1, x2) - limit || x > Math.max(x1, x2) + limit || y < Math.min(y1, y2) - limit || y > Math.max(y1, y2) + limit) continue;
    const dx = x2 - x1, dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1e-9)));
    const d = Math.hypot(x1 + t * dx - x, y1 + t * dy - y);
    if (d <= limit) D[k] = { d, s: r.bas[k] + t * r.uz[k], k };
  }
  const out: Cand[] = [];
  for (let k = 0; k < N; k++) {
    const c = D[k]; if (!c) continue;
    const p = D[(k + N - 1) % N], n = D[(k + 1) % N];
    if ((!p || c.d <= p.d + 1e-9) && (!n || c.d < n.d - 1e-9)) out.push(c);
  }
  return out;
}

export function pointAt(r: Route, s: number): [number, number] {
  s = ((s % r.L) + r.L) % r.L;
  let lo = 0, hi = r.uz.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (r.bas[m] <= s) lo = m; else hi = m - 1; }
  const [x1, y1] = r.xy[lo], [x2, y2] = r.xy[(lo + 1) % r.xy.length], f = Math.min(s - r.bas[lo], r.uz[lo]) / (r.uz[lo] || 1);
  return [x1 + (x2 - x1) * f, y1 + (y2 - y1) * f];
}

// Both travel directions of the loop (the ring runs it both ways) + each stop's position(s) along each.
export function buildNet(data: RouteData): Net {
  const cos = Math.cos(rad(data.hat.reduce((a, p) => a + p[0], 0) / data.hat.length));
  const pts = data.hat.map(([la, lo]) => toXY({ cos }, la, lo));
  const routes = [makeRoute(pts), makeRoute([...pts].reverse())];
  const stopS = routes.map((r) => {
    const o: Record<string, number[]> = {};
    for (const st of data.duraklar) {
      const [x, y] = toXY({ cos }, st.enlem, st.boylam);
      const ss: number[] = [];
      for (const c of candidates(r, x, y, 60).sort((a, b) => a.d - b.d)) // nearest first; passes within 80 m count as one
        if (ss.every((s) => Math.min(Math.abs(s - c.s), r.L - Math.abs(s - c.s)) > 80)) ss.push(c.s);
      o[st.ad] = ss;
    }
    return o;
  });
  return { routes, stopS, stops: data.duraklar, cos };
}

const heading = (hist: TrackState['hist'], t: number, x: number, y: number, prev: number | null) => {
  for (let i = hist.length - 1; i >= 0; i--) {
    const p = hist[i];
    if (t - p.t > 60) break;
    if (Math.hypot(x - p.x, y - p.y) >= 15) return Math.atan2(x - p.x, y - p.y);
  }
  return prev;
};

const dirOk = (r: Route, k: number, h: number | null) => h === null || angDiff(r.yon[k], h) <= Math.PI / 2;

// One GPS fix → snapped position. `prev` is the vehicle's state from the last call (undefined for the first fix).
export function track(net: Net, prev: TrackState | undefined, fix: Fix): { state: TrackState; res: Tracked } {
  const [x, y] = toXY(net, fix.lat, fix.lon), v = Math.max(0, fix.speed) / 3.6;
  const hist = (prev?.hist ?? []).filter((p) => fix.t - p.t <= 120);
  const head = heading(hist, fix.t, x, y, prev?.heading ?? null);
  hist.push({ t: fix.t, x, y });
  const speeds = [...(prev?.speeds ?? []), ...(v > 1 ? [v] : [])].slice(-6);
  const avg = speeds.length ? speeds.reduce((a, b) => a + b, 0) / speeds.length : DEFAULT_SPEED;
  const dt = prev ? fix.t - prev.t : -1;
  let h = -1, s = 0, abs = 0, dev = 0, back = false;
  const keep = prev && dt >= 0 && dt <= FORGET && prev.lost < LOST_MAX;
  if (keep) {
    const r = net.routes[prev.h], s0m = ((prev.s % r.L) + r.L) % r.L, far = Math.min(r.L / 2, AHEAD_FIXED + AHEAD_SPEED * dt);
    let best = Infinity;
    for (const c of candidates(r, x, y)) {
      let ds = (((c.s - s0m) % r.L) + r.L) % r.L;
      if (ds > r.L - BACK) ds -= r.L;
      if (ds < -BACK || ds > far) continue; // no jumps backwards, none beyond what the vehicle could drive
      const pen = c.d + 0.005 * Math.max(0, ds);
      if (pen < best) { best = pen; h = prev.h; s = c.s; dev = c.d; back = ds < 0; abs = prev.s + Math.max(0, ds); }
    }
    if (h < 0 && head !== null) { // turned around: the other direction, if its heading agrees
      const h2 = 1 - prev.h, r2 = net.routes[h2];
      for (const c of candidates(r2, x, y)) if (dirOk(r2, c.k, head) && c.d < best) { best = c.d; h = h2; s = c.s; abs = c.s; dev = c.d; back = false; }
    }
  } else {
    let best = Infinity;
    net.routes.forEach((r, hh) => { for (const c of candidates(r, x, y)) {
      const m = c.d + (dirOk(r, c.k, head) ? 0 : DIR_PENALTY);
      if (m < best) { best = m; h = hh; s = c.s; abs = c.s; dev = c.d; }
    } });
  }
  const base = { t: fix.t, heading: head, hist, speeds };
  if (h < 0) { // nothing within LIMIT of the line (or outside the window): raw fix, marked
    return { state: { h: prev?.h ?? 0, s: prev?.s ?? 0, lost: (prev?.lost ?? 0) + 1, ...base, t: prev?.t ?? fix.t },
      res: { matched: false, h: prev?.h ?? 0, s: prev?.s ?? 0, dev: 0, lat: fix.lat, lon: fix.lon, t: fix.t, speed: v, avg } };
  }
  const r = net.routes[h];
  if (back) { s = ((prev!.s % r.L) + r.L) % r.L; abs = prev!.s; } // jitter: stay where we were
  const [px, py] = pointAt(r, s), [lat, lon] = toLatLng(net, px, py);
  if (back) dev = Math.hypot(px - x, py - y);
  return { state: { h, s: abs, t: fix.t, lost: 0, heading: head, hist, speeds }, res: { matched: true, h, s: ((s % r.L) + r.L) % r.L, dev, lat, lon, t: fix.t, speed: v, avg } };
}

// Where the vehicle is `now` seconds: glide along the line at the last reported speed (capped: stale data must not run away).
export function glide(net: Net, res: Tracked, now: number, maxSec = 20, maxM = 250): LatLng {
  if (!res.matched) return [res.lat, res.lon];
  const ds = Math.min(Math.max(0, now - res.t), maxSec) * res.speed;
  const [x, y] = pointAt(net.routes[res.h], res.s + Math.min(ds, maxM));
  return toLatLng(net, x, y);
}

// Next stops ahead on the loop: distance along the route / moving-average speed (a learned tempo table can replace the speed later).
export function nextStops(net: Net, res: Tracked, n = 3, maxM = 4000): Eta[] {
  if (!res.matched) return [];
  const r = net.routes[res.h], v = Math.min(12, Math.max(2, res.avg || DEFAULT_SPEED));
  const out: Eta[] = [];
  for (const st of net.stops) {
    let m = Infinity;
    for (const ds of net.stopS[res.h][st.ad] ?? []) { let a = (((ds - res.s) % r.L) + r.L) % r.L; if (a > r.L - 15) a = 0; m = Math.min(m, a); }
    if (m <= maxM) out.push({ ad: st.ad, m, sn: m / v });
  }
  return out.sort((a, b) => a.m - b.m).slice(0, n);
}

export const fmtEta = (sn: number) => (sn < 45 ? 'şimdi' : `${Math.round(sn / 60)} dk`);

// Today's lessons from Kepler's "Çarşamba 11:30-13:29 / Ayazağa, Bina Z-19 - Perşembe 11:30-13:29 / …" strings.
// state: now = running, next = the first one still ahead, later, done.
const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
export type Lesson = { code: string; name: string; start: string; end: string; place: string; state: 'now' | 'next' | 'later' | 'done' };
export function todayLessons(classes: { code: string; name: string; yerZaman: string }[], day: number, nowMin: number): Lesson[] {
  const out = classes.flatMap((c) => (c.yerZaman ?? '').split(' - ').flatMap((x) => {
    const m = /^(\S+)\s+(\d{1,2}:\d\d)-(\d{1,2}:\d\d)\s*(?:\/\s*(.*))?$/.exec(x.trim());
    return m && m[1] === DAYS[day] ? [{ code: c.code, name: c.name, start: m[2], end: m[3], place: (m[4] ?? '').replace(/^Ayazağa,\s*/, '') }] : [];
  })).sort((a, b) => toMin(a.start) - toMin(b.start));
  let nextSet = false;
  return out.map((l) => {
    const state = toMin(l.end) < nowMin ? 'done' : toMin(l.start) <= nowMin ? 'now' : nextSet ? 'later' : (nextSet = true, 'next');
    return { ...l, state } as Lesson;
  });
}

// The girisv3 password form may only be posted to https on an ITU host, whatever redirects led to the page.
export const loginTargetOk = (action: string) => {
  try { const u = new URL(action); return u.protocol === 'https:' && /(^|\.)itu\.edu\.tr$/.test(u.hostname); } catch { return false; }
};

// ─── web login steps (girisv3) ───────────────────────────────────────────────────────────────────────────────
// What to do with the page the SSO walk just fetched: fill the password form, follow a meta/JS redirect, post an
// auto-submit form (only hidden inputs), or nothing (null = unknown page, give up).
// Accounts with several student records (yatay geçiş, ÇAP) must first pick one: on OBS (/login/SelectIdentity, a card per
// record + SetIdentity link) or on girisv3 (identityGuid links). Take the active record, preferring studentNo, the number the
// official app shows. No clue which one is current → don't guess (Kampüs Kart: money could go to the old card).
// shortcut: a link's record is the text before/in it (true on OBS; girisv3's page not seen live), revisit with a real page.
const IDENTITY = /<a\b[^>]*?\shref\s*=\s*(["'])((?:(?!\1).)*(?:SetIdentity|identityGuid)(?:(?!\1).)*)\1[^>]*>[\s\S]*?<\/a>/gi;
function pickIdentity(html: string, studentNo: string): string | null {
  let from = 0;
  const all = [...html.matchAll(IDENTITY)].map((m) => {
    const text = cellText(html.slice(from, m.index + m[0].length)); from = m.index + m[0].length;
    return { href: unescapeHtml(m[2]), active: /Durum\s*:?\s*akt[iıİ]f/i.test(text), mine: !!studentNo && text.includes(studentNo) };
  }).filter((x) => !/yetkiAnahtari=(?!ogrenci\b)/i.test(x.href)); // staff roles of the same person
  if (!all.length) return null;
  const active = all.filter((x) => x.active);
  return (active.find((x) => x.mine) ?? active[0] ?? all.find((x) => x.mine) ?? (all.length === 1 ? all[0] : null))?.href ?? 'unclear';
}

export type LoginStep = { step: 'password' | 'post'; action: string } | { step: 'hop'; url: string } | { step: 'unclear' };
export function loginStep(html: string, base: string, studentNo = ''): LoginStep | null {
  const act = /<form[^>]*action="([^"]*)"/.exec(html)?.[1];
  const action = act ? new URL(unescapeHtml(act), base).href : base;
  if (/tbPassword/.test(html)) return { step: 'password', action };
  const id = pickIdentity(html, studentNo);
  if (id) return id === 'unclear' ? { step: id } : { step: 'hop', url: new URL(id, base).href };
  if (/SelectIdentity/i.test(new URL(base).pathname)) return { step: 'unclear' };
  const hop = /http-equiv="refresh"[^>]*url=([^"']+)/i.exec(html) ?? /location(?:\.href)?\s*=\s*['"]([^'"]+)['"]/.exec(html);
  if (hop) return { step: 'hop', url: new URL(hop[1], base).href };
  if (act && !/type="(text|password)"/i.test(html)) return { step: 'post', action };
  return null;
}

// ─── dorm leave request: Telerik date picker fields ──────────────────────────────────────────────────────────
// `d` is d.M.yyyy. The portal reads the *_ClientState JSON, not the visible text; without it it files today's date.
export const izinIso = (d: string) => d.split('.').reverse().map((x, i) => (i ? x.padStart(2, '0') : x)).join('-'); // → yyyy-MM-dd
// Typed d.M.yyyy → ms; NaN if there is no such day (31.02, or 12.24: month and day swapped).
export const izinDay = (s: string) => {
  const [d, m, y] = s.split('.').map(Number), t = new Date(y, m - 1, d);
  return /^\d{1,2}\.\d{1,2}\.\d{4}$/.test(s) && t.getDate() === d && t.getMonth() === m - 1 ? +t : NaN;
};
export const izinDates = (k: 'Start' | 'End', d: string) => ({
  [`RadDatePicker${k}Date`]: izinIso(d), [`RadDatePicker${k}Date$dateInput`]: d,
  [`RadDatePicker${k}Date_dateInput_ClientState`]: JSON.stringify({ enabled: true, emptyMessage: '', validationText: `${izinIso(d)}-00-00-00`, valueAsString: `${izinIso(d)}-00-00-00`, minDateStr: '1980-01-01-00-00-00', maxDateStr: '2099-12-30-00-00-00', lastSetTextBoxValue: d }),
});
