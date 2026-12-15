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

export type Table = { headers: string[]; rows: string[][] };
const cellText = (h: string) => unescapeHtml(h.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
// Every <table> as headers + data rows, tags stripped. shortcut: non-greedy match assumes data tables aren't nested
// (true on the portal yurt pages, ASP.NET repeaters); revisit if a page nests one data table inside another.
export function parseTables(html: string): Table[] {
  return [...html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)].map(([, body]) => ({
    headers: [...body.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)].map((m) => cellText(m[1])),
    rows: [...body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)]
      .map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => cellText(c[1])))
      .filter((r) => r.some((c) => c)),
  })).filter((t) => t.headers.length || t.rows.length);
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
