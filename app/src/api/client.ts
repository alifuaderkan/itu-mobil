import AsyncStorage from '@react-native-async-storage/async-storage';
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
const NO_CACHE = /^(Login|Update|Delete|Save|Panic|YardimSubmit|YardimReply|NinovaCreateFileSystemToken|SearchPerson)/;

// Offline cache housekeeping at app start: past days' menus are never asked again; searches from older builds go too.
export async function pruneCache() {
  const today = new Date().toISOString().slice(0, 10);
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
    const key = NO_CACHE.test(method) ? null : `api:${method}:${buildQuery(params)}`;
    let data: T;
    try {
      const res = await fetch(`${BASE}?${qs}`, { headers: { 'User-Agent': 'ITUMobil/4.2.0' } });
      if (!res.ok) throw new Error(`${method}: HTTP ${res.status}`);
      data = (await res.json()) as T;
    } catch (e) {
      const cached = key && (await AsyncStorage.getItem(key).catch(() => null));
      if (cached) return JSON.parse(cached) as T;
      throw e;
    }
    // A dead token comes back as StatusCode 1 "Invalid Token." (live 12-14) with null lists: an error, not "nothing here".
    // StatusCode 1 alone also means "no data" for some methods, so match the message.
    if (data.StatusCode && /invalid token/i.test(data.ResultMessage ?? '')) throw new Error('Oturum geçersiz: Ayarlar → Çıkış yap, sonra tekrar giriş yap');
    if (key && !data.StatusCode) AsyncStorage.setItem(key, JSON.stringify(data)).catch(() => {});
    return data;
  }

  // Login exactly like the official app: base64 creds + per-device SecurityId → ~31-day Token.
  async login(userName: string, password: string, securityId: string, device = 'Android') {
    const b64 = (s: string) => btoa(unescape(encodeURIComponent(s))); // UTF-8 safe
    const r = await this.call<ApiResult & { Session?: LoginSession }>('LoginSessionEncoded', {
      UserName: b64(userName), Password: b64(password), SecurityId: securityId,
      DeviceName: device, DeviceModel: device, OSType: 0,
    });
    if (!r.Session?.IsAuthenticated) throw new Error(r.ResultMessage || 'Kullanıcı adı veya şifre hatalı');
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
