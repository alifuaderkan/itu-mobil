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


export type Course = { path: string; code: string; label: string };
export type NinovaFile = { href: string; name: string; size: string; date: string };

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
    return [{ href: unescapeHtml(a[1]), name: strip(a[2]), size: td[1] ?? '', date: td[2] ?? '' }];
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
