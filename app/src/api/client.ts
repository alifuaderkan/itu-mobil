import AsyncStorage from '@react-native-async-storage/async-storage';
// ITU Mobil API client — contract reverse-engineered from app 4.2.0.
// Endpoint: GET {base}?method=<Name>&<params...>  → JSON with StatusCode.
// See ~/itu-mobil/REVERSE_ENGINEERING.md

export const ENDPOINTS = {
  live: 'https://mobil.itu.edu.tr/v2/service/service.aspx',
  test: 'https://mobil.itu.edu.tr/v2/service/test/service.aspx',
} as const;

// Anonymous access: the app ships these fixed public credentials for
// unauthenticated methods (food, map, announcements, pharmacy, panic).
export const PUBLIC_AUTH = { Token: 'public@itu.edu.tr', SecurityId: 'public' };

export type Session = { Token: string; SecurityId: string } | null;

export type Notification = {
  NotificationObjectId: number; Title: string; SummaryText: string; ContentText: string;
  CreateDate: string; IsRead: boolean; ApplicationName: string; ApplicationTagColor: string;
};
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

const NO_CACHE = /^(Login|Update|Delete|Save|Panic|YardimSubmit|YardimReply|NinovaCreateFileSystemToken)/;

export class ItuClient {
  constructor(
    private base: string = ENDPOINTS.live,
    public locale: 'tr' | 'en' = 'tr',
    private session: Session = null,
  ) {}

  setSession(s: Session) { this.session = s; }

  // Generic call. auth=true uses the logged-in session; otherwise public creds.
  async call<T extends ApiResult>(
    method: string,
    params: Record<string, string | number | undefined> = {},
    opts: { auth?: boolean; setLocale?: boolean } = {},
  ): Promise<T> {
    const auth = opts.auth ? this.session ?? PUBLIC_AUTH : PUBLIC_AUTH;
    const qs = buildQuery({
      method,
      ...auth,
      ...(opts.setLocale !== false ? { Locale: this.locale } : {}),
      ...params,
    });
    // Offline fallback: reads are cached by method+params (never the token or a login/write call) and served
    // when the network fails, so screens show the last data instead of an error.
    const key = NO_CACHE.test(method) ? null : `api:${method}:${buildQuery(params)}`;
    try {
      const res = await fetch(`${this.base}?${qs}`, { headers: { 'User-Agent': 'ITUMobil/4.2.0' } });
      if (!res.ok) throw new Error(`${method}: HTTP ${res.status}`);
      const data = (await res.json()) as T;
      if (key && !data.StatusCode) AsyncStorage.setItem(key, JSON.stringify(data)).catch(() => {});
      return data;
    } catch (e) {
      const cached = key && (await AsyncStorage.getItem(key).catch(() => null));
      if (cached) return JSON.parse(cached) as T;
      throw e;
    }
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
  getClassList() {
    return this.call<ApiResult & { SinifList: any[] }>('NinovaGetKisiSinifList', {}, { auth: true });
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
  getAllAssignments() {
    return this.call<ApiResult & { OdevList: any[] }>('NinovaGetirKisiTumOdevler', {}, { auth: true });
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
  getAnnouncements() {
    return this.call<ApiResult & { AnnouncementInformationList: any[] }>('GetAnnouncementList');
  }
  getMarkerList() {
    return this.call<ApiResult & { MarkerTypeList: { MarkerTypeKey: string; MarkerTypeName: string }[]; MarkerList: Marker[] }>('GetMarkerList');
  }
  getSocialMediaURLs() {
    return this.call<ApiResult & Record<string, string | null>>('GetSocialMediaURLs');
  }
}

export const ituLive = new ItuClient();
