// Exam hall lookup: download a department site's hall-list PDF (or the announcement page linking to it) and search it.
// No login; only https itu.edu.tr hosts, PDFs up to 20 MB. Parsing lives in ../examSeat.ts.
import { allowedUrl, findSeats, hasDigits, pdfLinks, pdfPages, type Seat } from '../examSeat';
import { isPdfHead } from '../uploadCheck';

export type SeatResult = { url: string; seats: Seat[]; readable: boolean };
const MAX_PDF = 20 * 1024 * 1024;

async function get(url: string) {
  if (!allowedUrl(url)) throw new Error('Yalnız itu.edu.tr bağlantıları (https) açılır');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Sayfa açılmadı (HTTP ${res.status})`);
  if (!allowedUrl(res.url || url)) throw new Error('Bağlantı itu.edu.tr dışına yönlendirdi');
  if (Number(res.headers.get('content-length') ?? 0) > MAX_PDF) throw new Error('Dosya 20 MB sınırını aşıyor');
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > MAX_PDF) throw new Error('Dosya 20 MB sınırını aşıyor');
  return { bytes, url: res.url || url };
}

// `url` is the PDF itself, or an HTML page whose .pdf links (first 8) are searched instead.
export async function findExamSeat(url: string, no: string): Promise<SeatResult[]> {
  const first = await get(url);
  const targets = isPdfHead(first.bytes) ? [first]
    : await Promise.all(pdfLinks(new TextDecoder().decode(first.bytes), first.url).map((u) => get(u).catch(() => null)))
      .then((r) => r.filter((x): x is NonNullable<typeof x> => !!x && isPdfHead(x.bytes)));
  if (!targets.length) throw new Error('Bu adreste PDF bulunamadı');
  return targets.map((t) => {
    const pages = pdfPages(t.bytes);
    return { url: t.url, seats: findSeats(pages, no), readable: hasDigits(pages) };
  });
}
