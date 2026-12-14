// portal.itu.edu.tr yurt (dorm) pages. Same girisv3 cookie SSO as Ninova; ASP.NET WebForms, data in <table> repeaters.
// Read-only: borç (debt), onay bekleyen dekontlar (receipts awaiting approval), izinler, izin talepleri.
import { page, webLogin } from './web';
import { parseTables, type Table } from './html';
export type { Table } from './html';

const BASE = 'https://portal.itu.edu.tr';
const ensureSession = () => webLogin(`${BASE}/`, 'portal.itu.edu.tr');

export type YurtData = {
  borclar: Table | null;       // Borç Bilgileri
  dekontlar: Table | null;     // Onay Bekleyen Dekontlar
  izinler: Table | null;       // İzinler
  izinTalepleri: Table | null; // İzin Talepleri
};

// The first table whose header row contains any of the keywords.
const pick = (tables: Table[], ...kw: string[]) =>
  tables.find((t) => t.headers.some((h) => kw.some((k) => h.toLowerCase().includes(k.toLowerCase())))) ?? null;

export async function getYurt(): Promise<YurtData> {
  await ensureSession();
  const [mali, izin] = await Promise.all([
    page(`${BASE}/apps/yurt/yurt-bilgileri/mali-bilgiler.aspx`).then((p) => p.res.text()),
    page(`${BASE}/apps/yurt/yurt-bilgileri/izin-bilgileri.aspx`).then((p) => p.res.text()),
  ]);
  const mt = parseTables(mali), it = parseTables(izin);
  return {
    borclar: pick(mt, 'Borç Tipi', 'Kalan'),
    dekontlar: pick(mt, 'Dekont No'),
    izinler: pick(it, 'İzin Tipi', 'İzin Başlangıç'),
    izinTalepleri: pick(it, 'Talep Oluşturma'),
  };
}
