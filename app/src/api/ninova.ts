// Ninova files. Two channels, both live-verified (see REVERSE_ENGINEERING.md §6):
//  1. Resource files: mobile Token → NinovaCreateFileSystemToken → GET {Path}{fsToken}/odev/{OdevId}. No web login.
//  2. "Yüklediğiniz ödev dosyalarını indirin": Ninova web postback. Needs a web session, which we open
//     silently with the stored creds via plain-HTTP girisv3 login. The native cookie jar carries cookies across redirects.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ituLive, type ApiResult } from './client';
import { formBody, hiddenFields, page, webLogin } from './web';
import { parseBoard, parseCourses, parseFiles, parseThread, parseUploadRows, trDate, type NinovaFile, type Thread } from './html';
import { extOf, pdfHeadError, planUpload, type PickedFile } from '../uploadCheck';
export type { Course, NinovaFile, Post, Thread } from './html';

const BASE = 'https://ninova.itu.edu.tr';

export type Odev = { OdevId: number; DersKodu: string; OdevBaslik: string; OdevTeslimBitis: string;
  DosyaList: { DosyaAdi: string; Path: string }[]; DetailQuery: string };

// "&DersId=19940&SinifId=120016&OdevId=261903" → web page path
export const odevPath = (o: Odev) => {
  const q = Object.fromEntries(o.DetailQuery.split('&').filter(Boolean).map((p) => p.split('=')));
  return `/Sinif/${q.DersId}.${q.SinifId}/Odev/${o.OdevId}`;
};

// Already logged in → Ninova skips girisv3.
const ensureWebSession = () => webLogin(`${BASE}/Login.aspx?ReturnUrl=/Kampus1`, 'ninova.itu.edu.tr');

export async function saveAndShare(name: string, bytes: Uint8Array, mime: string) {
  const f = new File(Paths.cache, name.replace(/[\\/:*?"<>|]/g, '_'));
  f.create({ overwrite: true });
  await f.write(bytes);
  await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: name });
}

// 1. Instructor's resource file of an assignment.
export async function openResourceFile(o: Odev, file: Odev['DosyaList'][number]) {
  const { Token } = await ituLive.call<ApiResult & { Token: string }>('NinovaCreateFileSystemToken', {}, { auth: true });
  const url = `${file.Path.replace(/^http:/, 'https:')}${Token}/odev/${o.OdevId}`;
  const out = await File.downloadFileAsync(url, new File(Paths.cache, file.DosyaAdi), { idempotent: true });
  await Sharing.shareAsync(out.uri, { dialogTitle: file.DosyaAdi });
}

// 2. The files you submitted, as Ninova's zip ("Yüklediğiniz ödev dosyalarını indirin").
export async function downloadSubmitted(o: Odev) {
  await ensureWebSession();
  const url = BASE + odevPath(o);
  const p = await page(url);
  const html = await p.res.text();
  if (!/lbOdevDosyalar/.test(html)) throw new Error('Bu ödeve henüz dosya yüklememişsin');
  const r = await page(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formBody({ ...hiddenFields(html), __EVENTTARGET: 'ctl00$ContentPlaceHolder1$lbOdevDosyalar', __EVENTARGUMENT: '' }),
  });
  if (!/zip/.test(r.res.headers.get('content-type') ?? '')) throw new Error('Ninova dosyayı vermedi, tekrar dene');
  const bytes = new Uint8Array(await r.res.arrayBuffer());
  await saveAndShare(`${o.DersKodu} ${o.OdevBaslik}.zip`, bytes, 'application/zip');
}

// 3. Upload a submission (web only; the official app can't). REPLACES the previous submission.
// Several files go on the form's file rows in order (one $fuUpload input per row); a single file behaves as before.
export async function uploadSubmission(o: Odev, input: PickedFile | PickedFile[]) {
  const files = Array.isArray(input) ? input : [input];
  await ensureWebSession();
  const url = `${BASE}${odevPath(o)}/OdevGonder`;
  const html = await (await page(url)).res.text();
  const plan = planUpload(parseUploadRows(html), files);
  for (const { file } of plan) { // PDF signature check before anything is sent
    if (extOf(file.name) !== 'pdf') continue;
    const err = pdfHeadError(file.name, (await new File(file.uri).bytes()).subarray(0, 5));
    if (err) throw new Error(err);
  }
  const fd = new FormData();
  for (const [k, v] of Object.entries({ ...hiddenFields(html), __EVENTTARGET: 'ctl00$ContentPlaceHolder1$lbEkle', __EVENTARGUMENT: '' })) fd.append(k, v);
  for (const { row, file } of plan) {
    fd.append(row.field, { uri: file.uri, name: file.name, type: file.mimeType ?? 'application/octet-stream' } as any); // RN file part
  }
  const r = await page(url, { method: 'POST', body: fd });
  if (!/uyari-yesil/.test(await r.res.text())) throw new Error('Ninova yüklemeyi onaylamadı (dosya türünü kontrol et)');
}

// 4. Course files ("Ders Dosyaları"), scraped from the web (mobile NinovaGetirDosyalar returns empty).
export async function listCourses() {
  await ensureWebSession();
  return parseCourses(await (await page(`${BASE}/Kampus1`)).res.text());
}

export async function listFiles(path: string) {
  await ensureWebSession();
  return parseFiles(await (await page(BASE + path)).res.text());
}

// A ?g link is either a file (attachment) or a folder (HTML listing). Files are shared; folders return their rows.
export async function openNinovaFile(f: NinovaFile): Promise<NinovaFile[] | null> {
  await ensureWebSession();
  const { res } = await page(BASE + f.href);
  const type = res.headers.get('content-type') ?? '';
  const disp = res.headers.get('content-disposition') ?? '';
  // A real file always comes as an attachment — even .html documents (content-type text/html). A folder listing is
  // plain text/html with no attachment, so only then parse it as a folder. (Before, .html files opened as empty folders.)
  if (/text\/html/.test(type) && !/attachment/i.test(disp)) {
    const html = await res.text();
    if (/girisv3|tbPassword/.test(res.url + html.slice(0, 2000))) throw new Error('Ninova oturumu açılamadı');
    return parseFiles(html);
  }
  // Prefer the server's filename (has the real extension, e.g. .html/.pdf); the listing name often has none.
  const cd = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disp)?.[1];
  let name = f.name;
  if (cd) { try { name = decodeURIComponent(cd); } catch { name = cd; } }
  // shortcut: whole file in memory; fine for course PDFs, stream to disk if 100MB+ files show up.
  await saveAndShare(name, new Uint8Array(await res.arrayBuffer()), type.split(';')[0] || 'application/octet-stream');
  return null;
}

// 5. Message boards ("Mesaj Panosu"), scraped per course: the mobile feed (GetNinovaSinif) only returns your own posts.
export type BoardThread = Thread & { code: string; ts: number };
// Boards that didn't load come back in `failed` (course codes), so the screen says so instead of silently missing them.
export async function listBoard(): Promise<{ threads: BoardThread[]; failed: string[] }> {
  const courses = await listCourses();
  const failed: string[] = [];
  const boards = await Promise.all(courses.map(async (c) => {
    const code = c.code || c.label;
    try {
      const { res, url } = await page(`${BASE}${c.path}/MesajPanosu`);
      if (!res.ok || /girisv3|Login\.aspx/i.test(url)) throw new Error(code);
      return parseBoard(await res.text()).map((t) => ({ ...t, code, ts: trDate(t.date) }));
    } catch { failed.push(code); return []; }
  }));
  return { threads: boards.flat().sort((a, b) => b.ts - a.ts), failed: [...new Set(failed)] }; // newest first across all courses
}

export async function getThread(href: string) {
  await ensureWebSession();
  return parseThread(await (await page(BASE + href)).res.text());
}

// Board postbacks (plain WebForms, no __EVENTVALIDATION). These are visible to the whole class.
async function boardPostback(url: string, target: string, fields: Record<string, string>) {
  await ensureWebSession();
  const html = await (await page(url)).res.text();
  if (!Object.keys(fields).every((k) => html.includes(`name="${k}"`))) throw new Error('Bu panoya yazılamıyor');
  const { res } = await page(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formBody({ ...hiddenFields(html), ...fields, __EVENTTARGET: target, __EVENTARGUMENT: '' }) });
  return { before: html, after: await res.text() };
}

export async function replyThread(href: string, text: string) {
  const { before, after } = await boardPostback(BASE + href, 'ctl00$ContentPlaceHolder1$lbMesajEkle',
    { ctl00$ContentPlaceHolder1$txtMesaj: text });
  const posts = parseThread(after);
  if (posts.length <= parseThread(before).length) throw new Error('Ninova mesajı kaydetmedi');
  return posts;
}

export async function newThread(coursePath: string, title: string, text: string) {
  const url = `${BASE}${coursePath}/MesajPanosu`;
  await boardPostback(url, 'ctl00$ContentPlaceHolder1$lbEkle',
    { ctl00$ContentPlaceHolder1$txtBaslik: title, ctl00$ContentPlaceHolder1$txtIcerik: text });
  const board = parseBoard(await (await page(url)).res.text());
  if (!board.some((t) => t.title.trim() === title.trim())) throw new Error('Ninova konuyu kaydetmedi');
}
