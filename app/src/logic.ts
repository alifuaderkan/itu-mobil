

// ─── util ────────────────────────────────────────────────────────────────────────────────────────────────
// API dates come as "/Date(ms)/".
export const parseDate = (v: string) => new Date(Number(/\d+/.exec(v ?? '')?.[0] ?? 0));

export const fmtDate = (v: string) =>
  parseDate(v).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

// FNV-1a 32-bit: match a value without keeping it in the source.
export function hash32(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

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

// ─── html ────────────────────────────────────────────────────────────────────────────────────────────────
// Pure HTML helpers for ITU's server-rendered pages (no RN imports, so they can be unit-checked in Node).

// girisv3 encodes hidden values as entities (e.g. hfAppName "Öğrenci&#32;…"); sending them raw → Error.aspx.
export const unescapeHtml = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|lt|gt|apos|nbsp);/gi, (_, e: string) =>
  e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1))
  : { amp: '&', quot: '"', lt: '<', gt: '>', apos: "'", nbsp: ' ' }[e.toLowerCase()]!);

export function hiddenFields(html: string) {
  const out: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<input[^>]*type="hidden"[^>]*>/gi)) {
    const name = /name="([^"]*)"/.exec(tag)?.[1];
    if (name) out[name] = unescapeHtml(/value="([^"]*)"/.exec(tag)?.[1] ?? '');
  }
  return out;
}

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

const strip = (h: string) => unescapeHtml(h.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

// Left menu of /Kampus1: <strong>BLG 223E</strong> … <a href="/Sinif/{dersId}.{sinifId}">CRN: 12472</a>
export function parseCourses(html: string): Course[] {
  const seen = new Set<string>(), out: Course[] = [];
  let code = '';
  for (const m of html.matchAll(/<strong>([\s\S]*?)<\/strong>|<a[^>]*href="(\/Sinif\/\d+\.\d+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    if (m[1] !== undefined) code = strip(m[1]);
    else if (!seen.has(m[2])) { seen.add(m[2]); out.push({ path: m[2], code, label: strip(m[3]) }); }
  }
  return out;
}

// Rows of a DersDosyalari listing: <tr><td><img …><a href="…?g{id}">name</a></td><td>size</td><td>date</td></tr>
export function parseFiles(html: string): NinovaFile[] {
  return [...html.matchAll(/<tr[\s\S]*?<\/tr>/g)].flatMap(([tr]) => {
    const a = /<a[^>]*href="([^"]*\?g\d+)"[^>]*>([\s\S]*?)<\/a>/.exec(tr);
    if (!a) return [];
    const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => strip(x[1]));
    const kind = /ikon-([a-z0-9]+)\.png/i.exec(tr)?.[1]?.toLowerCase();
    return [{ href: unescapeHtml(a[1]), name: strip(a[2]), size: td[1] ?? '', date: td[2] ?? '', kind }];
  });
}


// Kampüs Kart home page (kampuskart.itu.edu.tr, Utarit): card no, "LABEL:" → value rows, and the top-up form's fields.
export type Kart = { cardNo: string; rows: [string, string][]; form: Record<string, string> };
export function parseKart(html: string): Kart {
  const cardNo = strip(/KART NO([\s\S]*?)<\/span>/.exec(html)?.[1] ?? '');
  const rows = [...html.matchAll(/<td[^>]*>\s*([^<]*?):\s*<\/td>\s*<td[^>]*>\s*([^<]*?)\s*<\/td>/g)]
    .map((m) => [strip(m[1]), strip(m[2])] as [string, string]);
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
// Kepler attendance strings → numbers. Live 12-14: genelKatilim "%85.714" = attended / held so far,
// katilim "6 / 21 (%28.6)" = attended / all hours of the term. So held = attended / rate.
export type Att = { rate: number; attended: number; total: number; held: number; absent: number; left: number };

// shortcut: assumes İTÜ's common %70 attendance rule (30% of term hours may be missed); some courses require more —
// upgrade if Kepler ever exposes the per-course limit.
export const MIN_RATE = 70;

export function attendance(genelKatilim: string | null | undefined, katilim: string | null | undefined): Att | null {
  const rate = parseFloat((genelKatilim ?? '').replace('%', '').replace(',', '.'));
  const m = /(\d+)\s*\/\s*(\d+)/.exec(katilim ?? '');
  if (!Number.isFinite(rate) || !m) return null;
  const attended = +m[1], total = +m[2];
  const held = rate > 0 ? Math.round(attended / (rate / 100)) : attended; // rate 0 with 0 attended: nothing held yet
  const absent = Math.max(0, held - attended);
  return { rate, attended, total, held, absent, left: Math.floor(total * (1 - MIN_RATE / 100)) - absent };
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
