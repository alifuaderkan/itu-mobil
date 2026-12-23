import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { getRandomBytes } from 'expo-crypto';
import { unzlibSync, zipSync } from 'fflate';
import { allowedUrl, filePart, isoDay, isSitePage, izinDates, loginStep, loginTargetOk, extOf, findSeats, freeRooms, hasDigits, hiddenFields, isPdfHead, parseUploadRows, parseOdevPage, pdfHeadError, type UploadSlot, pdfLinks, pdfPages, type PickedFile, planUpload, type Seat, type NinovaFile, parseBoard, parseCourses, parseFiles, parseKart, parseTables, parseThread, parsePlans, orderPrograms, prettyPrereq, section, selectValues, submittedOnPage, type DebtDekont, debtDekont, type Table, type Thread, trDate, unescapeHtml, type YoklamaHafta } from './logic';
import * as Sharing from 'expo-sharing';
import { Directory, File, FileMode, Paths } from 'expo-file-system';

// ─── client ──────────────────────────────────────────────────────────────────────────────────────────────
// ITU Mobil API client — contract reverse-engineered from app 4.2.0.
// Endpoint: GET {base}?method=<Name>&<params...>  → JSON with StatusCode.
// See ~/itu-mobil/REVERSE_ENGINEERING.md

// The test endpoint (…/v2/service/test/service.aspx) is noted in REVERSE_ENGINEERING.md.
const BASE = 'https://mobil.itu.edu.tr/v2/service/service.aspx';

// Anonymous access: the app ships these fixed public credentials for
// unauthenticated methods (food, map, announcements, pharmacy, panic).
export const PUBLIC_AUTH = { Token: 'public@itu.edu.tr', SecurityId: 'public' };

export type Session = { Token: string; SecurityId: string } | null;

export type Notification = {
  NotificationObjectId: number; Title: string; SummaryText: string; ContentText: string;
  CreateDate: string; IsRead: boolean; ApplicationName: string; ApplicationTagColor: string;
};
export type Sinif = { SinifId: number; DersId: number; DersKodu: string; SinifAdi: string; IsActive: boolean };
export type Duyuru = { DuyuruId: number; DersKodu: string; DuyuruBaslik: string; DuyuruAciklama: string; DuyuruTarihi: string; YetkiliAdSoyad: string };
export type Mesaj = { MBId: number; DersKodu: string; MBTitle: string; MessageText: string; DisplayName: string; PostDateTime: string };

export type LoginSession = {
  IsAuthenticated: boolean; Token: string; ValidUntil: string; // "/Date(ms)/"
  UserName: string; FirstName: string; LastName: string; ITUNumber: string; UnitName: string;
};

export type ApiResult = { StatusCode?: number; ResultCode?: string | null; ResultMessage?: string | null };

export function buildQuery(params: Record<string, string | number | undefined>): string {
  return Object.keys(params)
    .filter((k) => params[k] !== undefined)
    .sort()
    .map((k) => `${k}=${encodeURIComponent(String(params[k]))}`)
    .join('&');
}

export type ShuttleInfo = { Rota1: string[]; Rota2: string[]; Rota1Title: string; Rota2Title: string; AlertStatus: number; AlertTitle: string | null; AlertContent: string | null };
export type Marker = { MarkerName: string; MarkerDescription: string; Latitude: number; Longitude: number; MarkerTypeKey: string; ParentMarkerName: string };
export type Besin = { ValueName: string; Amount: string };
export type DailyMenu = { Baslik: string; Tarih: string; KaloriValue: string; TotalBesinList: Besin[] | null;
  FoodList: { FoodName: string; FoodType: string; FoodSideEffects: string[] | null; FoodBesinList: Besin[] | null }[] | null };

// Writes, logins and one-off lookups (directory searches: other people's data, a new key per query) are never cached.
// Live data: always asked fresh first (the cache is only the offline fallback).
const LIVE = /^(GetShuttlePositionList|GetPersonNotificationList|GetCardBalanceList)/;
// Stale-while-revalidate: a cached read is returned at once and refreshed in the background; when the refresh differs,
// listeners (useLoad) re-read silently. `force` (pull-to-refresh) skips the cache for the next reads.
// `epoch` bumps on sign-out: a refresh that started before it must not write the old user's data back after the wipe.
// `at`: when each key was last fetched. A key fetched under FRESH ms ago isn't fetched again: every notification makes all
// mounted screens re-read their keys, and each re-read used to start a new request.
export const swr = { force: false, epoch: 0, listeners: new Set<() => void>(), pending: new Set<string>(), at: new Map<string, number>() };
const FRESH = 30e3;
const isFresh = (k: string) => Date.now() - (swr.at.get(k) ?? 0) < FRESH;
// Same idea for anything that isn't a plain API read (web scrapes): stored under `c:`, shown at once, refreshed quietly.
export async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const force = swr.force, k = `c:${key}`, epoch = swr.epoch;
  const stored = await AsyncStorage.getItem(k).catch(() => null);
  const refresh = async () => {
    const d = await fn(), j = JSON.stringify(d);
    if (epoch !== swr.epoch) return d;
    swr.at.set(k, Date.now());
    // Written before anyone is told: a listener that re-reads too early would keep showing the old copy.
    if (j !== stored) { await AsyncStorage.setItem(k, j).catch(() => {}); if (stored) swr.listeners.forEach((f) => f()); }
    return d;
  };
  if (stored && !force) {
    if (!swr.pending.has(k) && !isFresh(k)) { swr.pending.add(k); refresh().catch(() => {}).finally(() => swr.pending.delete(k)); }
    return JSON.parse(stored) as T;
  }
  try { return await refresh(); } catch (e) { if (stored) return JSON.parse(stored) as T; throw e; }
}

// Runs a load with the cache bypassed (pull-to-refresh). Calls start synchronously, so the flag only covers this one.
export function fresh<T>(on: boolean, f: () => Promise<T>): Promise<T> {
  swr.force = on;
  try { return f(); } finally { swr.force = false; }
}

const NO_CACHE = /^(Login|Update|Delete|Save|Panic|YardimSubmit|YardimReply|NinovaCreateFileSystemToken|SearchPerson)/;

// Offline cache housekeeping at app start: past days' menus are never asked again; searches from older builds go too.
export async function pruneCache() {
  const today = isoDay(new Date()); // local, like the keys
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.removeMany(keys.filter((k) => k.startsWith('api:SearchPerson')
    || (/^api:GetDailyFoodMenuByDate:Day=(\d{4}-\d\d-\d\d)/.exec(k)?.[1] ?? '9') < today));
}

export class ItuClient {
  locale: 'tr' | 'en' = 'tr';
  private session: Session = null;

  setSession(s: Session) { this.session = s; }

  // Generic call. auth=true uses the logged-in session; otherwise public creds.
  async call<T extends ApiResult>(
    method: string,
    params: Record<string, string | number | undefined> = {},
    opts: { auth?: boolean } = {},
  ): Promise<T> {
    const auth = opts.auth ? this.session ?? PUBLIC_AUTH : PUBLIC_AUTH;
    const qs = buildQuery({
      method,
      ...auth,
      Locale: this.locale,
      ...params,
    });
    // Offline fallback: reads are cached by method+params (never the token or a login/write call) and served
    // when the network fails, so screens show the last data instead of an error.
    const force = swr.force, epoch = swr.epoch; // read before any await
    const key = NO_CACHE.test(method) ? null : `api:${method}:${buildQuery(params)}`;
    // RN's fetch never times out (see page()): a stalled call left screens spinning forever (Rehber search, 12-16).
    const get = async () => {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
      try {
        const res = await fetch(`${BASE}?${qs}`, { headers: { 'User-Agent': 'ITUMobil/4.2.0' }, signal: ctl.signal });
        if (!res.ok) throw new Error(`${method}: HTTP ${res.status}`);
        return (await res.json()) as T;
      } finally { clearTimeout(t); }
    };
    const stored = key ? await AsyncStorage.getItem(key).catch(() => null) : null;
    if (key && stored && !force && !LIVE.test(method)) {
      if (!swr.pending.has(key) && !isFresh(key)) {
        swr.pending.add(key);
        get().then(async (d) => {
          if (d.StatusCode || epoch !== swr.epoch) return;
          swr.at.set(key, Date.now());
          const j = JSON.stringify(d);
          if (j !== stored) { await AsyncStorage.setItem(key, j).catch(() => {}); swr.listeners.forEach((f) => f()); }
        }).catch(() => {}).finally(() => swr.pending.delete(key));
      }
      return JSON.parse(stored) as T;
    }
    let data: T;
    try { data = await get(); }
    catch (e) { if (stored) return JSON.parse(stored) as T; throw e; }
    // A dead token comes back as StatusCode 1 "Invalid Token." (live 12-14) with null lists: an error, not "nothing here".
    // StatusCode 1 alone also means "no data" for some methods, so match the message.
    if (data.StatusCode && /invalid token/i.test(data.ResultMessage ?? '')) throw new Error('Oturum geçersiz: Ayarlar → Çıkış yap, sonra tekrar giriş yap');
    if (key && !data.StatusCode && epoch === swr.epoch) {
      swr.at.set(key, Date.now());
      const j = JSON.stringify(data), saved = AsyncStorage.setItem(key, j).catch(() => {});
      // Only forced reads tell the other screens: LIVE ones change on every poll and would keep re-triggering themselves.
      if (force && stored && j !== stored) saved.then(() => swr.listeners.forEach((f) => f()));
    }
    return data;
  }

  // Login exactly like the official app: base64 creds + per-device SecurityId → ~31-day Token.
  async login(userName: string, password: string, securityId: string, device = 'Android') {
    const b64 = (s: string) => btoa(unescape(encodeURIComponent(s))); // UTF-8 safe
    const r = await this.call<ApiResult & { Session?: LoginSession }>('LoginSessionEncoded', {
      UserName: b64(userName), Password: b64(password), SecurityId: securityId,
      DeviceName: device, DeviceModel: device, OSType: 0,
    });
    if (!r.Session?.IsAuthenticated) throw Object.assign(new Error(r.ResultMessage || 'Kullanıcı adı veya şifre hatalı'), { rejected: true });
    return r.Session;
  }

  // --- Validated authed endpoints ---
  getUpcomingAssignments() {
    return this.call<ApiResult & { OdevList: any[] }>('NinovaGetirKisiYaklasanOdevlerV2', {}, { auth: true });
  }
  // All Ninova classes with IsActive (true = this term). DersId.SinifId matches the web path /Sinif/{DersId}.{SinifId}.
  getClassList() {
    return this.call<ApiResult & { SinifList: Sinif[] }>('NinovaGetKisiSinifList', {}, { auth: true });
  }
  getCardBalance() {
    return this.call<ApiResult & { CardList: any[] }>('GetCardBalanceList', {}, { auth: true });
  }
  getNotifications() {
    return this.call<ApiResult & { NotificationList: Notification[]; CountUnread: number }>('GetPersonNotificationList', {}, { auth: true });
  }
  // The list cuts ContentText at ~160 chars ("..."); this returns the full text.
  getNotification(id: number) {
    return this.call<ApiResult & { Notification: Notification }>('GetNotificationByNotificationIdAndPerson', { NotificationId: id }, { auth: true });
  }
  // Same calls as the official app: NotificationId = NotificationObjectId; "All" takes no extra params.
  markNotificationRead(id: number) {
    return this.call<ApiResult>('UpdateNotificationReadStatus', { NotificationId: id }, { auth: true });
  }
  markAllNotificationsRead() {
    return this.call<ApiResult>('UpdateNotificationReadStatusAll', {}, { auth: true });
  }
  // Despite the name: all your classes' assignments, announcements and message-board posts in one call.
  getNinovaFeed() {
    return this.call<ApiResult & { NinovaOdevListesi: any[]; NinovaDuyuruListesi: Duyuru[]; NinovaMesajListesi: Mesaj[] }>('GetNinovaSinif', {}, { auth: true });
  }

  // --- Validated anonymous endpoints ---
  getFoodMenus() {
    return this.call<ApiResult & { Baslik: string; Tarih: string; Yemek: string[] }>('GetFoodMenus');
  }
  // Template: 0 öğle, 1 akşam, 2 vegan öğle, 3 vegan akşam. Day = YYYY-MM-DD; ~1 month ahead incl. weekends (live 12-14).
  getDailyMenu(day: string, template: 0 | 1 | 2 | 3) {
    return this.call<ApiResult & DailyMenu>('GetDailyFoodMenuByDate', { Day: day, MenuTemplateKeyId: template });
  }
  // Campus life (anonymous). Shapes live-checked 12-14.
  getShuttleTimes() {
    return this.call<ApiResult & { StudentShuttleInformation: ShuttleInfo; StaffShuttleInformation: ShuttleInfo }>('GetShuttleInformation');
  }
  getShuttlePositions() {
    return this.call<ApiResult & { VehicleList: { DeviceNo: string; LastUpdate: string; Latitude: number; Longitude: number; Speed: number; TypeKey: string }[] }>('GetShuttlePositionList');
  }
  getPharmacies() {
    return this.call<ApiResult & { NobetciEczaneList: Record<string, any>[] }>('GetNobetciEczaneListAll');
  }
  getAlertPhones() {
    return this.call<ApiResult & Record<string, any>>('GetAlertPhoneNumbers');
  }
  getFaq() {
    return this.call<ApiResult & { FAQList: { BirimAdi: string; DraftTitle: string; DraftText: string; ObjectId: string }[] }>('YardimGetFAQList');
  }
  searchPerson(fullName: string) {
    return this.call<ApiResult & { PersonList: Record<string, any>[] }>('SearchPersonWithFullName', { FullName: fullName }, { auth: true });
  }
  getMarkerList() {
    return this.call<ApiResult & { MarkerTypeList: { MarkerTypeKey: string; MarkerTypeName: string }[]; MarkerList: Marker[] }>('GetMarkerList');
  }
}

export const ituLive = new ItuClient();

// ─── auth ────────────────────────────────────────────────────────────────────────────────────────────────
// "Log in once, never again": creds + device id live in SecureStore (Android Keystore / iOS Keychain).
// The Token lasts ~31 days; every app start refreshes it silently with the stored creds.

// Empties the native cookie jar that fetch and the WebView share (Android: CookieManager.removeAllCookies). RN internal
// with no TS types; CI fails the build if a React Native upgrade drops it. The native side never calls back when the
// device has no WebView, so give up after 3 s instead of hanging sign-out.
function clearCookies() {
  const { default: net } = require('react-native/Libraries/Network/RCTNetworking') as { default: { clearCookies: (cb: () => void) => void } };
  ninovaAt = 0; // the Ninova session cookie goes too
  return new Promise<void>((r) => { net.clearCookies(() => r()); setTimeout(r, 3000); });
}

const K = { creds: 'itu.creds', device: 'itu.deviceId', session: 'itu.session' };


async function deviceId() {
  let id = await SecureStore.getItemAsync(K.device);
  if (!id) {
    // 16 hex chars, like Android's getUniqueId(); stable for this install.
    id = Array.from(getRandomBytes(8), (b) => b.toString(16).padStart(2, '0')).join('');
    await SecureStore.setItemAsync(K.device, id);
  }
  return id;
}

async function apply(s: LoginSession, sid: string) {
  ituLive.setSession({ Token: s.Token, SecurityId: sid });
  await SecureStore.setItemAsync(K.session, JSON.stringify(s));
  return s;
}

export async function signIn(userName: string, password: string) {
  const sid = await deviceId();
  const s = await ituLive.login(userName, password, sid);
  await SecureStore.setItemAsync(K.creds, JSON.stringify({ userName, password }));
  return apply(s, sid);
}

// On app start: open instantly with the saved token, then quietly log in again in the background so the token never
// gets old (user's call, 12-14: "her girdiğinde çaktırmadan yenilensin"). Offline or a failed refresh keeps the old one.
export async function restore(onRejected?: () => void): Promise<LoginSession | null> {
  const [raw, creds, sid] = await Promise.all([
    SecureStore.getItemAsync(K.session), SecureStore.getItemAsync(K.creds), deviceId(),
  ]);
  if (!creds) return null;
  const { userName, password } = JSON.parse(creds);
  const epoch = swr.epoch; // signed out while the login was on its way: don't bring the old session back
  const relogin = () => ituLive.login(userName, password, sid).then((s) => (epoch === swr.epoch ? apply(s, sid) : null));
  const saved: LoginSession | null = raw ? JSON.parse(raw) : null;
  if (saved) {
    // A refusal (not a network error) means the password changed: cached screens would look fine with old data, so say so.
    relogin().catch((e) => { if (e?.rejected && epoch === swr.epoch) onRejected?.(); });
    return apply(saved, sid);
  }
  return relogin().catch(() => null);
}

// Background tasks: use the saved token as is (no relogin from the background).
export async function loadSaved(): Promise<boolean> {
  const [raw, sid] = await Promise.all([SecureStore.getItemAsync(K.session), deviceId()]);
  if (!raw) return false;
  ituLive.setSession({ Token: JSON.parse(raw).Token, SecurityId: sid });
  return true;
}

// Used by the Ninova web login (girisv3 has no token exchange, only the password form).
export async function getCreds(): Promise<{ userName: string; password: string } | null> {
  const raw = await SecureStore.getItemAsync(K.creds);
  return raw ? JSON.parse(raw) : null;
}

export async function signOut() {
  swr.epoch++;
  swr.at.clear();
  purgeCache(true);
  await Promise.all([K.creds, K.session].map((k) => SecureStore.deleteItemAsync(k)));
  // Personal data cached for offline use and the notification state go too.
  const keys = await AsyncStorage.getAllKeys().catch(() => [] as string[]);
  await AsyncStorage.removeMany(keys.filter((k) => k.startsWith('api:') || k.startsWith('c:') || k === 'notify.state' || k === 'warm.at' || k.startsWith('board.'))).catch(() => {});
  // Web sessions (Ninova, OBS, Kampüs Kart) live in cookies; left behind, the next account would act as this one.
  await clearCookies();
  resetKepler();
  ituLive.setSession(null);
}

// ─── web ─────────────────────────────────────────────────────────────────────────────────────────────────
// ITU web SSO (girisv3) for sites the mobile API doesn't cover (Ninova pages, Kepler/OBS).
// Plain HTTP with the stored creds; the native cookie jar keeps each site's session. See itu-sdk docs/itu-login.md.
export { hiddenFields, unescapeHtml };

// A bare/okhttp UA makes ITU sites ignore their auth cookie (login loop). Must look like a real browser.
export const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36';

export const formBody = (f: Record<string, string>) =>
  Object.entries(f).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');

// RN's fetch never times out: a request on a connection that died while the app was in the background hangs forever
// (endless "bağlanılıyor…" until pull-to-refresh opens a new one). Every request gets 15 s for the headers; body-less ones
// also one retry. Only FormData uploads are exempt (a big file on mobile data can take longer), and a POST is never sent twice.
export async function page(url: string, init: RequestInit = {}) {
  const send = async (timeout: boolean) => {
    const ctl = new AbortController(), t = timeout ? setTimeout(() => ctl.abort(), 15000) : 0;
    try { return await fetch(url, { ...init, signal: timeout ? ctl.signal : undefined, headers: { 'User-Agent': UA, ...(init.headers as object) } }); }
    finally { clearTimeout(t); }
  };
  const upload = init.body instanceof FormData;
  const res = await send(!upload).catch((e) => { if (init.body) throw e; return send(true); }); // humanError words it for the user
  return { res, url: res.url };
}

// shortcut: the whole file goes through memory; Ninova caps a submission at 50 MB, stream it if a site ever allows more.
const attach = (fd: FormData, field: string, file: PickedFile) => fd.append(field, filePart(file, () => new File(file.uri).bytes()) as any);

// GET a page of a logged-in site, or throw (see isSitePage).
async function sitePage(url: string, site: string) {
  const { res, url: at } = await page(url);
  const html = await res.text();
  if (!res.ok || !isSitePage(html, at, new URL(url).host)) throw new Error(`${site} sayfası açılmadı, tekrar dene`);
  return html;
}

const post = (url: string, f: Record<string, string>) =>
  page(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: formBody(f) });

// Open (or reuse) a session on `host`: GET loginUrl, post the girisv3 form once, follow meta/JS/auto-post hops.
// All logins share one cookie jar and one girisv3 session, so they run one at a time (later ones then skip the password
// form), and callers asking for the same host while it is in progress share that login.
let loginTail: Promise<unknown> = Promise.resolve();
const logins = new Map<string, Promise<void>>();
export function webLogin(loginUrl: string, host: string): Promise<void> {
  let p = logins.get(host);
  if (!p) {
    p = loginTail.catch(() => {}).then(() => walkLogin(loginUrl, host)).finally(() => logins.delete(host));
    logins.set(host, p); loginTail = p;
  }
  return p;
}

async function walkLogin(loginUrl: string, host: string) {
  let p = await page(loginUrl), posted = false;
  const saved = await SecureStore.getItemAsync(K.session), studentNo: string = saved ? JSON.parse(saved).ITUNumber ?? '' : '';
  for (let i = 0; i < 8; i++) {
    const at = new URL(p.url);
    if (at.host === host && !/SelectIdentity/i.test(at.pathname)) return; // OBS asks which student record on its own host
    if (/girisv3.*Error\.aspx/.test(p.url)) throw new Error('ITU girişi hata verdi, tekrar dene');
    const html = await p.res.text(), step = loginStep(html, p.url, studentNo);
    if (step?.step === 'password') {
      if (posted) throw new Error('ITU girişi reddetti (şifre değişmiş olabilir)');
      // The password only ever goes to an ITU host, whatever hops led here.
      if (!loginTargetOk(step.action)) throw new Error('Beklenmeyen giriş adresi, şifre gönderilmedi');
      const creds = await getCreds();
      if (!creds) throw new Error('Tekrar giriş yapmalısın');
      posted = true;
      p = await post(step.action, { ...hiddenFields(html), ctl00$ContentPlaceHolder1$tbUserName: creds.userName,
        ctl00$ContentPlaceHolder1$tbPassword: creds.password, ctl00$ContentPlaceHolder1$btnLogin: 'Giriş / Login' });
    } else if (step?.step === 'unclear') throw new Error('ITU birden fazla öğrenci kaydı gösterdi, hangisinin güncel olduğu anlaşılamadı');
    else if (step?.step === 'hop') p = await page(step.url);
    else if (step?.step === 'post') p = await post(step.action, hiddenFields(html));
    else break;
  }
  throw new Error(`${host} girişi tamamlanamadı`);
}

// ─── portal ──────────────────────────────────────────────────────────────────────────────────────────────
// portal.itu.edu.tr yurt (dorm) pages. Same girisv3 cookie SSO as Ninova; ASP.NET WebForms, data in <table> repeaters.
// Borç (debt), onay bekleyen dekontlar (receipts awaiting approval), izinler, izin talepleri; plus dekont upload.
export type { DebtDekont, Table } from './logic';

const portalBASE = 'https://portal.itu.edu.tr';
const ensureSession = () => webLogin(`${portalBASE}/`, 'portal.itu.edu.tr');
const maliURL = `${portalBASE}/apps/yurt/yurt-bilgileri/mali-bilgiler.aspx`;

export type YurtData = {
  borclar: Table | null;       // Borç Bilgileri
  borcDekont: DebtDekont[];    // per borç row: its dekont upload state
  islenmis: Table | null;      // İşlenmiş dekontlar (under Borç Bilgileri; usually just an "bulunamadı" alert)
  dekontlar: Table | null;     // Onay Bekleyen Dekontlar
  izinler: Table | null;       // İzinler
  izinTalepleri: Table | null; // İzin Talepleri
  poolId: string | null;       // assignmentPoolId of the leave-request form (null = the portal offers none)
};

// The first table whose header row contains any of the keywords.
const pick = (tables: Table[], ...kw: string[]) =>
  tables.find((t) => t.headers.some((h) => kw.some((k) => h.toLowerCase().includes(k.toLowerCase())))) ?? null;

// Tables are taken per <h3> section so a processed-dekont table ("Dekont No" too) never shows as "Onay Bekleyen".
function parseMali(html: string) {
  const bt = parseTables(section(html, 'Borç Bilgileri'));
  const borclar = pick(bt, 'Borç Tipi', 'Kalan');
  return {
    borclar,
    borcDekont: borclar?.raw.map(debtDekont) ?? [],
    islenmis: bt.find((t) => t !== borclar) ?? null,
    dekontlar: pick(parseTables(section(html, 'Onay Bekleyen Dekontlar')), 'Dekont No'),
  };
}
const portalHtml = (url: string) => sitePage(url, 'Portal');
const getMali = () => portalHtml(maliURL);

export const getYurt = (): Promise<YurtData> => cached('yurt', getYurtLive);
async function getYurtLive(): Promise<YurtData> {
  await ensureSession();
  const [mali, izin] = await Promise.all([getMali(), izinList()]);
  const it = parseTables(izin);
  return {
    ...parseMali(mali),
    izinler: pick(it, 'İzin Tipi', 'İzin Başlangıç'),
    izinTalepleri: pick(it, 'Talep Oluşturma'),
    poolId: /izin-talebi-olustur\.aspx\?assignmentPoolId=(\d+)/.exec(izin)?.[1] ?? null,
  };
}

// Leave request (izin talebi). Types are the portal's dropdown values; 3 Raporlu needs a report file, 5 İdari İzin takes an optional one.
export const IZIN_TYPES = [['2', 'Evci İzni'], ['3', 'Raporlu'], ['5', 'İdari İzin'], ['4', 'Yoklama İzni']] as const;
const izinURL = (poolId: string) => `${portalBASE}/apps/yurt/basvuru/izin-talebi-olustur.aspx?assignmentPoolId=${encodeURIComponent(poolId)}`;
const izinList = () => portalHtml(`${portalBASE}/apps/yurt/yurt-bilgileri/izin-bilgileri.aspx`);
const pendingIds = (html: string) => [...html.matchAll(/cancelVacationDemand\('(\d+)'/g)].map((m) => m[1]);
const postForm = (url: string, f: Record<string, string>, file?: { uri: string; name: string; mimeType?: string }) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(f)) fd.append(k, v);
  if (file) attach(fd, 'fileUploadSaglikBelgesi', file);
  return page(url, { method: 'POST', body: fd, headers: { Origin: portalBASE, Referer: url } }).then((p) => p.res.text());
};
// Captured 12-16: picking the type autoposts (the server resets the dates and adds the file input), then "Kaydet" posts the
// form. The Telerik date pickers are read from their *_ClientState JSON, not the visible text: without it the portal silently
// files today's date. The portal does NOT validate an empty description (it creates the request anyway), so the UI must.
// Dates are d.M.yyyy. Success = a new pending request ("Geri Çek" button) shows up in the list.
export async function createIzin(poolId: string, r: { type: string; desc: string; start: string; end: string; file?: { uri: string; name: string; mimeType?: string } }) {
  await ensureSession();
  const url = izinURL(poolId);
  const before = pendingIds(await izinList());
  const base = { DropDownListVacationTypes: r.type, TextBoxDescription: r.desc, ...izinDates('Start', r.start), ...izinDates('End', r.end) };
  const step = await postForm(url, { ...hiddenFields(await portalHtml(url)), ...base, __EVENTTARGET: 'DropDownListVacationTypes' });
  if (!/btnCreateDormSubDemand/.test(step)) throw new Error('Portal izin formunu açmadı');
  const sent = await postForm(url, { ...hiddenFields(step), ...base, __EVENTTARGET: '', btnCreateDormSubDemand: 'Kaydet' }, r.file).then(() => null, (e) => e);
  const now = await izinList().then(pendingIds, () => { throw new Error('Gönderim doğrulanamadı, Yurt ekranını yenileyip bak'); });
  if (now.some((id) => !before.includes(id))) return;
  throw new Error(sent ? 'Bağlantı koptu, talep gönderilmedi' : 'Portal talebi kabul etmedi (tarih ve belgeyi kontrol et)');
}

// "İzin Talebini Geri Çek": the row's id comes from its button; the portal shows a confirm page ("Evet, Sil") and the row vanishes.
export async function cancelIzin(poolId: string, id: string) {
  await ensureSession();
  const url = `${portalBASE}/apps/yurt/basvuru/izin-talebi-geri-cek.aspx?assignmentPoolId=${encodeURIComponent(poolId)}&SubDemandObjectId=${encodeURIComponent(id)}`;
  const html = await portalHtml(url);
  if (!/id="btnEvet"/.test(html) || /btnEvet"[^>]*disabled/.test(html)) throw new Error('Bu talep artık geri çekilemez, Yurt ekranını yenile');
  const sent = await postForm(url, { ...hiddenFields(html), __EVENTTARGET: '', btnEvet: 'Evet, Sil' }).then(() => null, (e) => e);
  const left = await izinList().then(pendingIds, () => { throw new Error('Durum doğrulanamadı, Yurt ekranını yenileyip bak'); });
  if (left.includes(id)) throw new Error(sent ? 'Bağlantı koptu, talep geri çekilmedi' : 'Portal talebi geri çekmedi');
}

// The uploaded dekont of a debt (the portal's "Belge Detayı" link), saved and handed to the share/open sheet.
// The embed page wasn't seen live, so accept every shape: the file itself, or an HTML page whose
// iframe/embed/object/img points at it (URL or data: URI).
export async function openDekont(doc: string) {
  await ensureSession();
  let { res } = await page(`${portalBASE}/apps/yurt/yurt-bilgileri/document-detail-embed.aspx?id=${encodeURIComponent(doc)}`);
  let type = res.headers.get('content-type') ?? '';
  let bytes: Uint8Array | null = null;
  if (/text\/html/.test(type)) {
    const html = await res.text();
    if (/girisv3|tbPassword/.test(res.url + html.slice(0, 2000))) throw new Error('Portal oturumu açılamadı');
    const src = /<(?:iframe|embed|object|img)\b[^>]*\b(?:src|data)\s*=\s*["']([^"']+)["']/i.exec(html)?.[1];
    if (!src) throw new Error('Dekont dosyası bulunamadı');
    const data = /^data:([^;,]+);base64,(.*)$/s.exec(src);
    if (data) { type = data[1]; bytes = Uint8Array.from(atob(data[2]), (c) => c.charCodeAt(0)); }
    else {
      res = (await page(new URL(unescapeHtml(src), res.url).href)).res;
      type = res.headers.get('content-type') ?? '';
      if (/text\/html/.test(type)) throw new Error('Dekont dosyası bulunamadı');
    }
  }
  if (!bytes) bytes = new Uint8Array(await res.arrayBuffer());
  const mime = type.split(';')[0].trim() || 'application/octet-stream';
  const ext = ({ 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' } as Record<string, string>)[mime] ?? 'bin';
  await saveAndShare(serverName(res) ?? `dekont-${doc}.${ext}`, bytes, mime);
}

// Dekont (payment receipt) upload for one debt, found by its assessment id (`key`), never by row position.
// Captured 12-15: the row's file input onchange submits the form as-is (empty __EVENTTARGET) with the period/unit
// dropdowns. The portal takes one dekont per debt; after it the input turns into a "Belge Detayı" link.
// The page itself is the source of truth: checked fresh before (no double upload) and after (even if the POST errored).
export async function uploadDekont(key: string, file: { uri: string; name: string; mimeType?: string }) {
  await ensureSession();
  const html = await getMali();
  const row = parseMali(html).borcDekont.find((d) => d.key === key);
  if (!row) throw new Error('Bu borç portalda artık yok, Yurt ekranını yenile');
  if (row.doc) throw new Error('Bu borcun dekontu zaten yüklenmiş');
  if (!row.field) throw new Error('Bu borç için dekont yükleme kapalı');
  const fd = new FormData();
  for (const [k, v] of Object.entries({ ...hiddenFields(html), ...selectValues(html), __EVENTTARGET: '', __EVENTARGUMENT: '', __LASTFOCUS: '' })) fd.append(k, v);
  attach(fd, row.field, file);
  const sent = await page(maliURL, { method: 'POST', body: fd, headers: { Origin: portalBASE, Referer: maliURL } }).then(() => null, (e) => e);
  const now = await getMali().then((h) => parseMali(h).borcDekont.find((d) => d.key === key), () => { throw new Error('Yükleme durumu doğrulanamadı, Yurt ekranını yenileyip bak'); });
  if (now?.doc) return;
  throw new Error(sent ? 'Bağlantı koptu, dekont yüklenmedi' : 'Portal dekontu kabul etmedi (dosya türünü kontrol et)');
}

// ─── kepler ──────────────────────────────────────────────────────────────────────────────────────────────
// Kepler (obs.itu.edu.tr) grades. girisv3 session cookies → GET /ogrenci/auth/jwt (raw JWT, ~5.4 h) → Bearer on /api.
// Endpoints/fields from itu-sdk docs/kepler-api.md.

const OBS = 'https://obs.itu.edu.tr';
let jwt: Promise<string> | null = null; // one shared login: the screens' parallel calls must not race two SSO walks
export const resetKepler = () => { jwt = null; };

async function fetchJwt() {
  const body = (await (await page(`${OBS}/ogrenci/auth/jwt`)).res.text()).trim().replace(/^"|"$/g, '');
  return body.split('.').length === 3 ? body : '';
}

// Cookies → JWT; else girisv3 login; else the web session is stuck (seen after OTA restarts: no error, OBS just never
// connects, fixed by sign out + in), so do that ourselves: drop the cookies and log in clean. `fresh` skips straight to it.
async function obsLogin(fresh: boolean) {
  let t = fresh ? '' : await fetchJwt();
  if (!t && !fresh) { await webLogin(`${OBS}/ogrenci/`, 'obs.itu.edu.tr'); t = await fetchJwt(); }
  if (!t) { await clearCookies(); await webLogin(`${OBS}/ogrenci/`, 'obs.itu.edu.tr'); t = await fetchJwt(); }
  if (!t) throw new Error('OBS oturumu açılamadı');
  return t;
}
const getJwt = (fresh = false) => {
  if (!jwt || fresh) jwt = obsLogin(fresh).catch((e) => { jwt = null; throw e; });
  return jwt;
};

async function api<T>(path: string, retry = true): Promise<T> {
  const p = getJwt(), t = await p;
  const { res } = await page(`${OBS}/api/ogrenci/${path}`, { headers: { Authorization: `Bearer ${t}` } });
  // Rejected token: the cookie session would hand the same one back, so log in clean (once, shared by parallel calls).
  if (res.status === 401 && retry) { if (jwt === p) getJwt(true); return api(path, false); }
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
export type Yoklama = { genelKatilim: string | null; katilim: string | null; yoklamaHaftaListe?: YoklamaHafta[] | null } | null;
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
  programlar: () => api<{ ogrenciProgramBilgiListesi: { ogrenciProgramId: number; programAdi: string }[] }>('OgrenciProgamListesi/').then((r) => r.ogrenciProgramBilgiListesi ?? []),
  mezuniyet: (programId: number) => api<{ mezuniyetimeNeKaldiBilgi: Mezuniyet | null }>(`MezuniyetimeNeKaldi/${programId}`).then((r) => r.mezuniyetimeNeKaldiBilgi),
  // A department change leaves two programs (the portal shows a tab each); the old one may hold the credits.
  mezuniyetler: async () => (await Promise.all((await kepler.programlar()).map(async (p) => ({ ad: p.programAdi, m: await kepler.mezuniyet(p.ogrenciProgramId) }))))
    .filter((x): x is { ad: string; m: Mezuniyet } => !!x.m),
  // Transcript preview PDF: { belgeAsByteArray: base64 }.
  transkript: () => api<{ belgeAsByteArray: string }>('Belgeler/TranskriptOnizleme').then((r) => r.belgeAsByteArray),
};

// ─── kampuskart ──────────────────────────────────────────────────────────────────────────────────────────
// Kampüs Kart (kampuskart.itu.edu.tr, Utarit). Login: /User/LoginITU → girisv3 → back (same SSO walker as Ninova/OBS).
// Top-up is a form POST to /Kart/Odeme that lands on Akbank's 3D page; we hand that POST to a WebView and never touch card data.

export const KK = 'https://kampuskart.itu.edu.tr';

// Kampüs Kart pages open a red "Çerez Politikası" modal until the ASP.NET consent cookie is set (the notice itself says
// continuing counts as consent). On its pages only: set that cookie (same string the site's OK button writes) and hide
// the modal on the page that is already rendered. Bank pages are untouched.
export const NO_COOKIE_MODAL = `(function () {
  if (location.hostname !== 'kampuskart.itu.edu.tr') return;
  document.cookie = '.AspNet.Consent=yes; max-age=31536000; path=/; secure; samesite=none';
  var s = document.createElement('style');
  s.textContent = '#DialogEdit:has(#cookieConsent), body:has(#cookieConsent) .modal-backdrop { display: none !important; }' +
    ' body:has(#cookieConsent) { overflow: auto !important; }';
  (document.head || document.documentElement).appendChild(s);
})(); true;`;

export async function kartHome() {
  let p = await page(`${KK}/`);
  if (/\/User\/Log/i.test(p.url)) {
    await webLogin(`${KK}/User/LoginITU`, 'kampuskart.itu.edu.tr');
    p = await page(`${KK}/`);
  }
  const k = parseKart(await p.res.text());
  if (!k.form.__RequestVerificationToken) throw new Error('Kampüs Kart oturumu açılamadı');
  return k;
}

// Cached view for the balance tiles. The antiforgery token is dropped: it's short-lived and only topUpRequest needs it (live).
export const kartView = () => cached('kart', async () => ({ ...(await kartHome()), form: {} as Record<string, string> }));

// WebView source for "Yemekhane Karta Para Yükleme" with a fresh antiforgery token. amount in TL.
export async function topUpRequest(amount: number) {
  const { form } = await kartHome();
  const min = parseFloat(form.YUKLEME_MIN || '0');
  if (!(amount > 0) || amount < min) throw new Error(`En az ${min.toFixed(2)} ₺ yüklenebilir`);
  return {
    uri: `${KK}/Kart/Odeme`, method: 'POST' as const,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formBody({ ...form, ISLEM: 'ParaYukle', TALEP_NEDEN_ID: '', TUTAR: amount.toFixed(2) }),
  };
}

// ─── ninova ──────────────────────────────────────────────────────────────────────────────────────────────
// Ninova files. Two channels, both live-verified (see REVERSE_ENGINEERING.md §6):
//  1. Resource files: the assignment page's link {odev page}?g{file id} (web session; the fsToken URL broke 12-18).
//  2. "Yüklediğiniz ödev dosyalarını indirin": Ninova web postback. Needs a web session, which we open
//     silently with the stored creds via plain-HTTP girisv3 login. The native cookie jar carries cookies across redirects.
export type { Course, NinovaFile, Post, Thread } from './logic';

const ninovaBASE = 'https://ninova.itu.edu.tr';

export type Odev = { OdevId: number; DersKodu: string; OdevBaslik: string; OdevTeslimBitis: string;
  DosyaList: { DosyaAdi: string; Path: string }[]; DetailQuery: string };

// "&DersId=19940&SinifId=120016&OdevId=261903" → web page path
export const odevPath = (o: Odev) => {
  const q = Object.fromEntries(o.DetailQuery.split('&').filter(Boolean).map((p) => p.split('=')));
  return `/Sinif/${q.DersId}.${q.SinifId}/Odev/${o.OdevId}`;
};

// Already logged in → Ninova skips girisv3.
// Remembered for 5 min: without it every listing GETs the login page first (twice the requests on every app start).
let ninovaAt = 0;
const ensureWebSession = async () => {
  if (Date.now() - ninovaAt < 5 * 60e3) return;
  await webLogin(`${ninovaBASE}/Login.aspx?ReturnUrl=/Kampus1`, 'ninova.itu.edu.tr');
  ninovaAt = Date.now();
};

// Files we downloaded or copied for sharing/uploading (dekonts, homework zips, picked files, APKs) stay in the cache dir.
// Start-up removes the ones older than a day (a share sheet may still be reading a fresh one); sign-out removes all.
export function purgeCache(all = false) {
  const walk = (dir: Directory) => {
    for (const f of dir.list()) {
      if (f instanceof Directory) { if (/^(DocumentPicker|expo-sharing)$/.test(f.name) || dir.name === 'expo-sharing') walk(f); continue; } // picked and shared-to-us files live in there
      try { if (all || Date.now() - (f.info().modificationTime ?? 0) > 864e5) f.delete(); } catch { /* in use: next time */ }
    }
  };
  try { walk(new Directory(Paths.cache)); } catch { /* cache dir unreadable */ }
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, '_');
// The file name the server sends (Content-Disposition), if any.
function serverName(res: Response) {
  const n = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(res.headers.get('content-disposition') ?? '')?.[1];
  try { return n && decodeURIComponent(n); } catch { return n; }
}

export async function saveAndShare(name: string, bytes: Uint8Array, mime: string) {
  const f = new File(Paths.cache, safeName(name));
  f.create({ overwrite: true });
  await f.write(bytes);
  await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: name });
}

// 1. Instructor's resource file of an assignment, via the assignment page's own link ({odev page}?g{file id}; the id is
// the last segment of the API's Path). The mobile fsToken URL ({Path}{token}/odev/{id}) stopped working on 12-18: it
// 302s to http://ninova.itu.edu.tr, which Android's cleartext policy refuses.
export async function openResourceFile(o: Odev, file: Odev['DosyaList'][number]) {
  const id = /\/(\d+)\/?$/.exec(file.Path)?.[1];
  if (!id) throw new Error('Dosya bağlantısı tanınmadı');
  const r = await fetchNinovaFile({ href: `${odevPath(o)}?g${id}`, name: file.DosyaAdi, size: '', date: '' });
  if ('rows' in r) throw new Error('Ninova dosyayı vermedi, tekrar dene');
  await saveAndShare(r.name, r.bytes, r.mime);
}

// Assignment details, read from the assignment's own web page: the instructor's description (rich text) and the "İstenen
// Dosyalar" table (what the submission must contain). If the page can't be read, fall back to the feed's description.
export async function odevDetails(o: Odev): Promise<{ description: string; slots: UploadSlot[] | null }> {
  try {
    const d = parseOdevPage(await ninovaHtml(odevPath(o)));
    return { description: d.description || (o as { OdevAciklama?: string }).OdevAciklama || '', slots: d.slots };
  } catch { return { description: (o as { OdevAciklama?: string }).OdevAciklama ?? '', slots: null }; }
}

// 2. The files you submitted, as Ninova's zip ("Yüklediğiniz ödev dosyalarını indirin").
export async function downloadSubmitted(o: Odev) {
  const url = ninovaBASE + odevPath(o), html = await ninovaHtml(odevPath(o));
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

// Is this assignment already uploaded? One GET of its page. Throws on any failure (caller keeps the reminder).
export async function isSubmitted(o: Odev) {
  return submittedOnPage(await ninovaHtml(odevPath(o)));
}

// 3. Upload a submission (web only; the official app can't). REPLACES the previous submission.
// Several files go on the form's file rows in order (one $fuUpload input per row); a single file behaves as before.
export async function uploadSubmission(o: Odev, files: PickedFile[]) {
  const path = `${odevPath(o)}/OdevGonder`, url = ninovaBASE + path, html = await ninovaHtml(path);
  const plan = planUpload(parseUploadRows(html), files);
  for (const { file } of plan) { // PDF signature check before anything is sent
    if (extOf(file.name) !== 'pdf') continue;
    const h = new File(file.uri).open(FileMode.ReadOnly); // only the signature, not the whole file
    let head: Uint8Array;
    try { head = await h.readBytes(5); } finally { h.close(); }
    const err = pdfHeadError(file.name, head);
    if (err) throw new Error(err);
  }
  const fd = new FormData();
  for (const [k, v] of Object.entries({ ...hiddenFields(html), __EVENTTARGET: 'ctl00$ContentPlaceHolder1$lbEkle', __EVENTARGUMENT: '' })) fd.append(k, v);
  for (const { row, file } of plan) attach(fd, row.field, file);
  const r = await page(url, { method: 'POST', body: fd });
  if (!/uyari-yesil/.test(await r.res.text())) throw new Error('Ninova yüklemeyi onaylamadı (dosya türünü kontrol et)');
}

// Exam hall lookup (Muhlis Anıl Özkan): a department site's hall-list PDF, or the announcement page linking to it.
// No login; only https itu.edu.tr hosts (not the SSO ones), PDFs up to 20 MB. Parsed on the device.
export type SeatResult = { url: string; seats: Seat[]; readable: boolean };
const MAX_PDF = 20 * 1024 * 1024;
async function getPublic(url: string) {
  if (!allowedUrl(url)) throw new Error('Yalnız itu.edu.tr bağlantıları (https) açılır');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Sayfa açılmadı (HTTP ${res.status})`);
  if (!allowedUrl(res.url || url)) throw new Error('Bağlantı itu.edu.tr dışına yönlendirdi');
  if (Number(res.headers.get('content-length') ?? 0) > MAX_PDF) throw new Error('Dosya 20 MB sınırını aşıyor');
  // shortcut: without a content-length the body is read before the cap check; fine for itu.edu.tr, stream if abused.
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > MAX_PDF) throw new Error('Dosya 20 MB sınırını aşıyor');
  return { bytes, url: res.url || url };
}
// `url` is the PDF itself, or an HTML page whose .pdf links (first 8) are searched instead.
export async function findExamSeat(url: string, no: string): Promise<SeatResult[]> {
  const first = await getPublic(url);
  const targets = isPdfHead(first.bytes) ? [first]
    : (await Promise.all(pdfLinks(new TextDecoder().decode(first.bytes), first.url).map((u) => getPublic(u).catch(() => null))))
      .filter((x): x is NonNullable<typeof x> => !!x && isPdfHead(x.bytes));
  if (!targets.length) throw new Error('Bu adreste PDF bulunamadı');
  return targets.map((t) => {
    const pages = pdfPages(t.bytes, unzlibSync);
    return { url: t.url, seats: findSeats(pages, no), readable: hasDigits(pages) };
  });
}

// 4. Course files ("Ders Dosyaları"), scraped from the web (mobile NinovaGetirDosyalar returns empty).
// Every Ninova page read goes through here (see sitePage). A page that didn't open also drops the remembered session, so
// "tekrar dene" logs in again instead of trusting it for the rest of the 5 minutes.
async function ninovaHtml(path: string) {
  await ensureWebSession();
  try {
    const html = await sitePage(ninovaBASE + path, 'Ninova');
    if (/girisv3/.test(html.slice(0, 2000))) throw new Error('Ninova oturumu açılamadı, tekrar dene'); // a hop to the login site
    return html;
  } catch (e) { ninovaAt = 0; throw e; }
}

export const listCourses = () => cached('ninova:courses', async () => parseCourses(await ninovaHtml('/Kampus1')));

export const listFiles = (path: string) => cached(`ninova:${path}`, async () => parseFiles(await ninovaHtml(path)));

// After sign-in, quietly list every course's files so the Dosya tab opens instantly; new files then slide in.
// Sequential on purpose: one Ninova session, no hammering. Failures are ignored (the tab loads on demand).
export async function warmNinovaFiles() {
  // Once a day: the cache refreshes quietly whenever a folder is opened, so walking every folder at each start is wasted requests.
  const at = Number(await AsyncStorage.getItem('warm.at').catch(() => null));
  if (Date.now() - at < DAY) return;
  for (const c of await listCourses()) {
    for (const d of ['DersDosyalari', 'SinifDosyalari']) {
      const walk = async (rows: NinovaFile[], depth: number) => {
        for (const f of rows) if (f.kind === 'klasor' && depth < 3) await walk(await folderRows(f).catch(() => []), depth + 1);
      };
      await walk(await listFiles(`${c.path}/${d}`).catch(() => []), 0);
    }
  }
  AsyncStorage.setItem('warm.at', String(Date.now())).catch(() => {});
}

// A ?g link is either a file (attachment) or a folder (HTML listing).
type Fetched = { rows: NinovaFile[] } | { name: string; bytes: Uint8Array; mime: string };
async function fetchNinovaFile(f: NinovaFile): Promise<Fetched> {
  await ensureWebSession();
  const { res } = await page(ninovaBASE + f.href);
  const type = res.headers.get('content-type') ?? '';
  const disp = res.headers.get('content-disposition') ?? '';
  // A real file always comes as an attachment — even .html documents (content-type text/html). A folder listing is
  // plain text/html with no attachment, so only then parse it as a folder. (Before, .html files opened as empty folders.)
  if (/text\/html/.test(type) && !/attachment/i.test(disp)) {
    const html = await res.text();
    if (/girisv3|tbPassword/.test(res.url + html.slice(0, 2000)) || !/<form[\s>]/i.test(html)) throw new Error('Ninova oturumu açılamadı');
    return { rows: parseFiles(html) };
  }
  // Prefer the server's filename (has the real extension, e.g. .html/.pdf); the listing name often has none.
  // shortcut: whole file in memory; fine for course PDFs, stream to disk if 100MB+ files show up.
  return { name: serverName(res) ?? f.name, bytes: new Uint8Array(await res.arrayBuffer()), mime: type.split(';')[0] || 'application/octet-stream' };
}

// Files are shared; folders return their rows.
export async function openNinovaFile(f: NinovaFile): Promise<NinovaFile[] | null> {
  if (f.kind === 'klasor') return folderRows(f); // known folder: cached, refreshed quietly
  const r = await fetchNinovaFile(f);
  if ('rows' in r) return r.rows;
  await saveAndShare(r.name, r.bytes, r.mime);
  return null;
}

const folderRows = (f: NinovaFile) => cached(`ninova:${f.href}`, async () => {
  const r = await fetchNinovaFile(f);
  if (!('rows' in r)) throw new Error('Klasör açılamadı');
  return r.rows;
});

// Selected files and folders (recursively) → one zip → share sheet, like the web's "Tüm Dosyaları İndir (ZIP)".
// shortcut: held in memory and capped at MAX_ZIP files / MAX_ZIP_BYTES; stream to disk if whole courses of big files are needed.
const MAX_ZIP = 300, MAX_ZIP_BYTES = 150 * 1024 * 1024;
export async function zipNinovaFiles(items: NinovaFile[], zipName: string) {
  const out: Record<string, Uint8Array> = {};
  let total = 0;
  const add = async (list: NinovaFile[], dir: string) => {
    for (let i = 0; i < list.length; i += 4) await Promise.all(list.slice(i, i + 4).map(async (f) => {
      if (Object.keys(out).length >= MAX_ZIP) throw new Error(`En fazla ${MAX_ZIP} dosya indirilebilir, daha az seç`);
      const r = await fetchNinovaFile(f);
      if ('rows' in r) return add(r.rows, `${dir}${safeName(f.name)}/`);
      let n = `${dir}${safeName(r.name)}`;
      for (let k = 2; out[n]; k++) n = n.replace(/(\.[^./]+)?$/, ` (${k})$1`); // same name twice
      if ((total += r.bytes.length) > MAX_ZIP_BYTES) throw new Error(`Toplam boyut ${MAX_ZIP_BYTES >> 20} MB'ı aşıyor, daha az dosya seç`);
      out[n] = r.bytes;
    }));
  };
  await add(items, '');
  if (!Object.keys(out).length) throw new Error('İndirilecek dosya yok');
  await saveAndShare(`${zipName}.zip`, zipSync(out, { level: 0 }), 'application/zip');
}

// 5. Message boards ("Mesaj Panosu"), scraped per course: the mobile feed (GetNinovaSinif) only returns your own posts.
export type BoardThread = Thread & { code: string; ts: number };
// Boards that didn't load come back in `failed` (course codes), so the screen says so instead of silently missing them.
export async function listBoard(): Promise<{ threads: BoardThread[]; failed: string[] }> {
  const courses = await listCourses(); // may come from the cache, so it doesn't prove there is a session
  await ensureWebSession();
  const failed: string[] = [], threads: BoardThread[] = [];
  // 4 at a time: Android runs 5 requests per host, and a queued one would use up its 15 s waiting.
  for (let i = 0; i < courses.length; i += 4) {
    let err: unknown;
    await Promise.all(courses.slice(i, i + 4).map(async (c) => {
      const code = c.code || c.label;
      try { threads.push(...parseBoard(await ninovaHtml(`${c.path}/MesajPanosu`)).map((t) => ({ ...t, code, ts: trDate(t.date) }))); }
      catch (e) { failed.push(code); err = e; }
    }));
    if (failed.length === Math.min(i + 4, courses.length)) throw err; // not one board opened: Ninova is down, don't walk the rest
  }
  return { threads: threads.sort((a, b) => b.ts - a.ts), failed: [...new Set(failed)] }; // newest first across all courses
}

export async function getThread(href: string) {
  return parseThread(await ninovaHtml(href));
}

// Board postbacks (plain WebForms, no __EVENTVALIDATION). These are visible to the whole class.
async function boardPostback(path: string, target: string, fields: Record<string, string>) {
  const html = await ninovaHtml(path);
  if (!Object.keys(fields).every((k) => html.includes(`name="${k}"`))) throw new Error('Bu panoya yazılamıyor');
  const { res } = await page(ninovaBASE + path, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formBody({ ...hiddenFields(html), ...fields, __EVENTTARGET: target, __EVENTARGUMENT: '' }) });
  return { before: html, after: await res.text() };
}

export async function replyThread(href: string, text: string) {
  const { before, after } = await boardPostback(href, 'ctl00$ContentPlaceHolder1$lbMesajEkle',
    { ctl00$ContentPlaceHolder1$txtMesaj: text });
  const posts = parseThread(after);
  if (posts.length <= parseThread(before).length) throw new Error('Ninova mesajı kaydetmedi');
  return posts;
}

export async function newThread(coursePath: string, title: string, text: string) {
  const path = `${coursePath}/MesajPanosu`;
  await boardPostback(path, 'ctl00$ContentPlaceHolder1$lbEkle',
    { ctl00$ContentPlaceHolder1$txtBaslik: title, ctl00$ContentPlaceHolder1$txtIcerik: text });
  const board = parseBoard(await ninovaHtml(path));
  if (!board.some((t) => t.title.trim() === title.trim())) throw new Error('Ninova konuyu kaydetmedi');
}

// ─── ituhelper (io) ──────────────────────────────────────────────────────────────────────────────────────
// Community course data from itu-helper (github.com/itu-helper/data), pipe-separated.
// Used for empty-room lookup and prerequisite text — things the student APIs don't expose.
// Cached a day in AsyncStorage; these files are a few MB and change rarely.

const ituhelperioBASE = 'https://raw.githubusercontent.com/itu-helper/data/refs/heads/main';
const DAY = 24 * 60 * 60 * 1000;

// Parsed rows stay in memory for an hour: one prerequisite search reads courses.psv 16 times.
const psvMem = new Map<string, { t: number; rows: Promise<string[][]> }>();
function psv(name: string) {
  const m = psvMem.get(name);
  if (m && Date.now() - m.t < 3600e3) return m.rows;
  const rows = loadPsv(name);
  psvMem.set(name, { t: Date.now(), rows });
  rows.catch(() => psvMem.delete(name));
  return rows;
}

async function loadPsv(name: string): Promise<string[][]> {
  const key = `ituhelper:${name}`;
  const cached = await AsyncStorage.getItem(key).catch(() => null);
  const old = cached ? JSON.parse(cached) : null;
  if (old && Date.now() - old.t < DAY) return old.rows;
  // A 404/429 page must not be cached as data for a day; keep serving the old copy if there is one.
  const r = await fetch(`${ituhelperioBASE}/${name}`).catch(() => null);
  if (!r?.ok) { if (old) return old.rows; throw new Error('Ders verisi indirilemedi, tekrar dene'); }
  const text = await r.text();
  // Android can't read back a stored value over 2 MB, and courses.psv is 4 MB because of its descriptions (column 7): drop them.
  const cols = name === 'courses.psv' ? 6 : undefined;
  const rows = text.split('\n').filter(Boolean).map((l) => l.split('|', cols).map((c) => c.trim()));
  AsyncStorage.setItem(key, JSON.stringify({ t: Date.now(), rows })).catch(() => {});
  return rows;
}

export type Building = { code: string; name: string };
export const buildings = () => psv('building_codes.psv').then((r) => r.map(([code, name]) => ({ code, name }))
  .filter((b) => b.code).sort((a, b) => a.name.localeCompare(b.name, 'tr')));


// Rooms in `building` free *right now* (not booked by any lesson at the current weekday+time), plus each room's next booking today.
export const emptyRooms = async (building: string) => freeRooms(await psv('lessons.psv'), building, new Date());


// courses.psv: code|title|lang|credits|ects|prereqText|type|description. prereqText "Yok" = none.
export type CatalogCourse = { code: string; title: string; prereq: string };
export async function searchCourses(query: string): Promise<CatalogCourse[]> {
  const q = query.trim().toUpperCase().replace(/\s+/g, '');
  if (q.length < 2) return [];
  const rows = await psv('courses.psv');
  return rows.filter(([code]) => code && code.replace(/\s+/g, '').toUpperCase().includes(q))
    .slice(0, 40).map(([code, title, , , , prereq]) => ({ code, title, prereq: (prereq ?? '').trim() || 'Yok' }));
}


// Courses that list `code` among their prerequisites ("bu ders neyi açar").
export async function unlocks(code: string): Promise<string[]> {
  const re = new RegExp(`(^|[^A-Z0-9])${code.replace(/\s+/g, ' ')}( |$)`);
  const no = code.split(/\s+/).pop()!; // cheap check first: prettyPrereq on all 11 000 courses is slow
  const out = new Set<string>();
  for (const [c, , , , , prereq] of await psv('courses.psv')) if (prereq?.includes(no) && re.test(prettyPrereq(prereq))) out.add(c);
  return [...out].sort();
}


// Department plans (course_plans.txt, ~1.5 MB) reduced to the newest plan per department, cached like a web scrape.
export const coursePlans = () => cached('plans', async () => {
  const r = await fetch(`${ituhelperioBASE}/course_plans.txt`).catch(() => null);
  if (!r?.ok) throw new Error('Ders verisi indirilemedi, tekrar dene');
  return parsePlans(await r.text());
});

// Departments to show first for this student (see orderPrograms). A failed program lookup just means "pick one yourself".
export async function myDepartments() {
  const plans = await coursePlans();
  const ps = await kepler.programlar().catch(() => []);
  return { plans, ...orderPrograms(ps.map((p) => ({ id: p.ogrenciProgramId, name: p.programAdi })), Object.keys(plans)) };
}

// code → prerequisite text for the courses of one plan (what prereqSvg needs).
export async function planPrereqs(sems: string[][]) {
  const want = new Set(sems.flat()), out: Record<string, string> = {};
  for (const [c, , , , , prereq] of await psv('courses.psv')) if (want.has(c) && prereq) out[c] = prereq;
  return out;
}
