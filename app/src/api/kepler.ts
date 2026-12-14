// Kepler (obs.itu.edu.tr) grades. girisv3 session cookies → GET /ogrenci/auth/jwt (raw JWT, ~5.4 h) → Bearer on /api.
// Endpoints/fields from itu-sdk docs/kepler-api.md.
import { page, webLogin } from './web';

const OBS = 'https://obs.itu.edu.tr';
let jwt = '';
export const resetKepler = () => { jwt = ''; };

async function fetchJwt() {
  const body = (await (await page(`${OBS}/ogrenci/auth/jwt`)).res.text()).trim().replace(/^"|"$/g, '');
  return body.split('.').length === 3 ? body : '';
}

async function api<T>(path: string, retry = true): Promise<T> {
  if (!jwt) jwt = await fetchJwt();
  if (!jwt) { await webLogin(`${OBS}/ogrenci/`, 'obs.itu.edu.tr'); jwt = await fetchJwt(); }
  if (!jwt) throw new Error('OBS oturumu açılamadı');
  const { res } = await page(`${OBS}/api/ogrenci/${path}`, { headers: { Authorization: `Bearer ${jwt}` } });
  if (res.status === 401 && retry) { jwt = ''; return api(path, false); } // token expired
  if (!res.ok) throw new Error(`OBS hatası (${res.status})`);
  return res.json();
}

export type Donem = { akademikDonemId: number; donemKodu: string; akademikDonemAdi: string; sonAkademikDurumDonemId: boolean };
export type HarfNotu = { crn: string; bransKodu: string; dersKodu: string; dersAdiTR: string; harfNotu: string };
export type KayitliSinif = { sinifId: number; crn: string; bransKodu: string; dersKodu: string; dersAdiTR: string; yerZamanBilgiTR: string };
// Live 12-13: numbers come as strings here (not/ortalama/katkı/standartSapma).
export type DonemIciNot = { degerlendirmeOlcutuAdi: string; sinifBasariDegerlendirmeOlcutuId: number; not: string | null; degerlendirmeKatkisi: string;
  ortalama: string | null; standartSapma: string | null; aciklama: string; sinifSirasi: number | null; ogrenciSayisi: number | null };
export type AkademikDurum = { genelNotOrtalamasi: number; donemlikNotOrtalamasi: number; alinanKredi: number; sinifSeviye: string };
// Attendance: genelKatilim like "%85", katilim like "17/20". Week detail exists but we only surface the summary.
export type Yoklama = { genelKatilim: string | null; katilim: string | null } | null;
export type Final = { dersKodu: string; dersAdiTR: string; baslangicTarihi: string; bitisTarihi: string; finalMekanList: { derslikKodu: string }[] | null };
export type MezunDers = { donemNo: number; bransKodu: string | null; dersAdi: string; kredisiDec: number; isMet: boolean; harfNotu: string | null; crn: string | null };
// Live 12-14. crn set on a not-yet-met course = taking it this term.
export type Mezuniyet = { metKrediTotal: number; metIngKrediTotal: number; gpa: number; toplamDersSayisi?: number; tamamlananDersSayisi?: number;
  ogrenciTamamlananStaj?: number; dersPlaniVM?: { gerekliMezuniyetKredisi?: number; gerekliIngilizceKredi?: number; gerekliStajGunu?: number };
  checkMetMezuniyetList: MezunDers[] };

export const kepler = {
  donemler: () => api<{ ogrenciDonemListesi: Donem[] }>('DonemListesi/').then((r) => r.ogrenciDonemListesi),
  akademikDurum: (d: number) => api<{ akademikDurum: AkademikDurum }>(`AkademikDurum/${d}`).then((r) => r.akademikDurum),
  harfNotlari: (d: number) => api<{ sinifHarfNotuResultList: HarfNotu[] }>(`Sinif/SinifHarfNotuListesi/${d}`).then((r) => r.sinifHarfNotuResultList ?? []),
  siniflar: (d: number) => api<{ kayitSinifResultList: KayitliSinif[] }>(`sinif/KayitliSinifListesi/${d}`).then((r) => r.kayitSinifResultList ?? []),
  donemIci: (s: number) => api<{ sinifDonemIciNotListesi: DonemIciNot[] }>(`Sinif/SinifDonemIciNotListesi/${s}`).then((r) => r.sinifDonemIciNotListesi ?? []),
  yoklama: (s: number) => api<{ sinifOgrenciYoklama: Yoklama }>(`sinif/SinifOgrenciYoklama/${s}`).then((r) => r.sinifOgrenciYoklama),
  finalTakvimi: (d: number) => api<{ finalBilgiList: Final[] }>(`takvim/FinalTakvimi?donemId=${d}`).then((r) => r.finalBilgiList ?? []),
  programlar: () => api<{ ogrenciProgramBilgiListesi: { ogrenciProgramId: number }[] }>('OgrenciProgamListesi/').then((r) => r.ogrenciProgramBilgiListesi ?? []),
  mezuniyet: (programId: number) => api<{ mezuniyetimeNeKaldiBilgi: Mezuniyet | null }>(`MezuniyetimeNeKaldi/${programId}`).then((r) => r.mezuniyetimeNeKaldiBilgi),
  // Transcript preview PDF: { belgeAsByteArray: base64 }.
  transkript: () => api<{ belgeAsByteArray: string }>('Belgeler/TranskriptOnizleme').then((r) => r.belgeAsByteArray),
};
