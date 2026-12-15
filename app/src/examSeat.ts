// Exam hall lists published as PDFs on department sites: find a student number, read hall + seat order.
// Pure (only fflate for Flate streams) so scripts/test-exam-seat.mjs runs it in Node.
//
// shortcut: a minimal text extractor, not a PDF renderer. It reads the page content streams' Tj/TJ strings
// (literal and hex) in file order. PDFs whose fonts use glyph-id encodings (Type0 / Identity-H subsets, common for
// Word/Excel exports) come out unreadable; extractText then yields no digits and the screen says so.
import { unzlibSync } from 'fflate';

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
export function pdfPages(bytes: Uint8Array): string[] {
  const raw = latin1(bytes), pages: string[] = [];
  for (const m of raw.matchAll(/<<((?:(?!>>\s*stream)[\s\S])*?)>>\s*stream\r?\n/g)) {
    const dict = m[1], start = m.index! + m[0].length;
    if (/\/Subtype\s*\/(?:Image|Form|Type1C|CIDFontType0C|OpenType)|\/Type\s*\/(?:XRef|ObjStm|Metadata)/.test(dict)) continue;
    const end = raw.indexOf('endstream', start);
    if (end < 0) continue;
    let data = bytes.subarray(start, end);
    if (/\/FlateDecode/.test(dict)) { try { data = unzlibSync(data); } catch { continue; } }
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
