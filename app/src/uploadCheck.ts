// Pre-flight checks for Ninova submissions (pure, so scripts/test-upload.mjs can run it in Node).
// Ninova's OdevGonder form has one file input per row; files are placed on the rows in order.
import type { UploadRow } from './api/html';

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

// A ".pdf" that isn't a PDF is what Ninova rejects with no explanation; check the signature locally.
export const pdfHeadError = (name: string, head: Uint8Array) =>
  extOf(name) === 'pdf' && !isPdfHead(head) ? `${name} geçerli bir PDF değil (%PDF- imzası yok)` : null;
