# ITU Mobil 4.2.0 — Reverse Engineering Notları

APK: İTÜ Mobil 4.2.0 (88 MB, depoda yok) · package `com.v2.itumobil` · versionName **4.2.0** (code 101)
minSdk 24 · targetSdk 35 · araçlar: [hermes-dec](https://github.com/P1sec/hermes-dec) (Hermes→JS), jadx (Java). Çıktılar telif nedeniyle depoda değil.

## 1. Teknoloji yığını
- **React Native (New Architecture / Fabric + TurboModules)** — `libreactnative.so`, `libappmodules.so`, `libreact_codegen_*`.
- **Hermes** JS motoru (bytecode v96). JS kodu `assets/index.android.bundle` (4.4 MB bytecode). Geri açıldı → `re/decompiled.js` (826k satır, register-makine formatında, okunur ama minified).
- **react-native-reanimated** (`libreanimated.so`, 3 MB) — animasyonlar.
- Redux + redux-toolkit (reselect `createSelector`), react-navigation (native-stack + bottom-tabs), axios, moment, i18next (TR/EN locale).
- **Firebase** (Analytics + Messaging/push): project `refined-legend-648`, sender `564045530729`, Google OAuth client `564045530729-...apps.googleusercontent.com`. (Bunlar APK içinde açıkta — Firebase istemci anahtarları genel, sır değil.)
- Native 3rd-party RN modülleri (jadx `com/`): `rnmaps` (react-native-maps), `horcrux/svg`, `learnium/RNDeviceInfo`, `swmansion` (reanimated/gesture-handler/screens), `th3rdwave` (safe-area), `reactnativecommunity`, `calendarevents`, `autoskeleton` (skeleton loader), `caverock` (androidsvg), `zoontek` (edge-to-edge/bootsplash).

## 2. Backend API (en kritik kısım)
Tek giriş noktası, ASP.NET `.aspx` RPC-tarzı:

```
live: https://mobil.itu.edu.tr/v2/service/service.aspx
test: https://mobil.itu.edu.tr/v2/service/test/service.aspx
```

- Çağrı biçimi: **axios GET**, query string paramlarıyla. Metot adı `method=` ile geçiyor.
- Ortak param alan adları (`decorateParams` ile ekleniyor): `Token`, `SecurityId`, `Locale`, `method`, `test`, `path`, `ITUNumber`.
- Auth: her metodun `shouldAuthenticated` bayrağı var → true ise istekte geçerli `Token` + `SecurityId` (kullanıcı oturumundan) ekleniyor. `shouldSetLocale` → redux `stringSource.key` (tr/en) eklenir. `shouldRewriteMethodName` → metot adı `method` alanına yazılır.
- **Anonim/public erişim**: oturumsuz çağrılarda sabit `Token: "public@itu.edu.tr"`, `SecurityId: "public"` kullanılıyor (ör. acil durum/panik, eczane, yemek — `shouldAuthenticated:false` olanlar). Bunlar açık kamu token'ı.

### Tespit edilen 58 API metodu (gruplu)
- **Profil/bildirim**: GetPersonalInformationV2, GetPersonPhotoV2, GetPersonNotificationListV2, DeleteNotificationRelation, UpdateNotificationReadStatus(+All), GetNotificationByNotificationIdAndPerson/AndDevice, SavePushNotificationToken, GetWidgetDesignInformationV243.
- **Akademik**: GetPersonNextLessonV2, GetPersonNextFinalV2, GetDonemIciNotlari / DonemSonuNotlari (ekranlar), SiniflarimScreen, Danışman bilgisi, OBS (webview).
- **Ninova (LMS)**: NinovaGetirKisi{Ajanda,TumOdevler,YaklasanOdevlerV2,Duyurular,Odevler}, NinovaGetirOdevByOdevId, NinovaGetirDuyuruByDuyuruId, NinovaCreateFileSystemToken, NinovaGetirDosyalar, NinovaGetKisiSinifList, GetNinovaSinif, eğitmen tarafı (NinovaGuncelleOdev, NinovaEkleDuyuru, NinovaSilDuyuru, NinovaGetirEgitmenOdevler).
- **Kampüs yaşam**: GetDailyFoodMenuByDate / GetFoodMenus (yemekhane), GetCardBalanceList (kart bakiye, auth), GetNobetciEczaneListAll, GetMarkerList (harita), CheckShuttleStatus / GetShuttleInformation(+V2,+Rota) / GetShuttlePositionList (ring takip), GetCampusTourInformationByTourId.
- **Rehber/duyuru**: SearchPersonWithFullName, GetPersonContactInformationList, GetAnnouncementList, GetSocialMediaURLs, GetAlertPhoneNumbers.
- **Acil durum (anonim)**: PanicAlert, PanicSolved, PanicMove, PanicStatus.
- **Yardım/ticket**: Yardim{SubmitTicket, ReplyTicket, GetFAQList, GetPersonTicketCount/List, GetTicketListAktifProblem, GetTicketDetailList, GetCategoryList, GetUnitList}.
- **Diğer**: CreateLimitedAuthToken, CallKeplerService (Kepler = ITU servis gateway), PortalServicesGetMenuItemList (dinamik menü — sunucudan sürülüyor).
- **CallKeplerService (live 12-14)**: `method=CallKeplerService&path=<obs /api/ogrenci path>&ITUNumber=<Session.ITUNumber>&Token=<Session.Token>&SecurityId=<cihaz>` → obs.itu.edu.tr/api/ogrenci/<path> ile aynı JSON, **girisv3/JWT olmadan**. `test=aka` (İTÜ SuperApp kullanıyor) gereksiz. Uygulama şimdilik girisv3+JWT yolunu kullanıyor; Kepler girişi sorun çıkarırsa bu yola geçilebilir.
- **OBS /api/ogrenci yolları (live 12-14, JWT)**: `sinif/SinifOgrenciYoklama/{sinifId}` (genelKatilim "%85.714", katilim "6 / 21 (%28.6)", yoklamaHaftaListe), `takvim/FinalTakvimi?donemId=` (finalBilgiList; tarih yerel saat, offset yok; finalMekanList {binaAdi, derslikKodu}), `OgrenciProgamListesi/`, `MezuniyetimeNeKaldi/{ogrenciProgramId}` (checkMetMezuniyetList, dersPlaniVM.gerekli*, gerekliStajGunu/ogrenciTamamlananStaj), `KayitDurumu`, `Belgeler/TranskriptOnizleme` (belgeAsByteArray = base64 PDF).

### Dış/webview servisleri
sis.itu.edu.tr (OBS), ninova, kutuphane.itu.edu.tr/m/, akademi, etkinlik.itu.edu.tr, mezun, webmail, bidb, tanitim, 250yil, radyo.
**ITU Radyo stream**: `http://160.75.86.29:{8090,8095,8097}/` → Classic / Jazz&Blues / Rock kanalları (ITU iç ağ, HTTP — cleartext).

## 3. Ekran / navigasyon haritası (76 Screen, bottom-tab + native-stack)
splash → signin → BottomTabs(Home, MainMenu, Ninova, Profile...). Başlıca ekranlar:
HomeScreen (widget'lı dashboard, GetWidgetDesignInformation ile dinamik), MainMenuScreen, ServicesMenuScreen/ServicesWebViewScreen, CafeteriaScreen+FoodDetail, ShuttleServiceScreen(+Detail), PharmacyScreen/PharmacyMapsScreen, MapScreen (GetMarkerList), RehberScreen(+Detail), EventsScreen(+Detail), NinovaMain→(Odevler/Duyurular/Dosyalar + Detail/Update/Ekle), SiniflarimScreen, DonemIci/DonemSonuNotlariScreen, FinalTakvimiScreen, DanismanBilgiScreen, YoklamaScreen (QR), QrProfileScreen, EmergencyScreen (panik), AssistanceScreen + ticket akışı (NewTicket/Reply/ShowAll/TicketDetail), NotificationScreen(+Detail), ProfileScreen, SettingsScreen, FontScreen, AddShortCut (ana ekran kısayol özelleştirme), AboutUsScreen, FeedbackFormScreen, OBSScreen(webview).

## 4. İzinler (manifest)
INTERNET, ACCESS_FINE/COARSE_LOCATION, NETWORK/WIFI_STATE, WAKE_LOCK, READ/WRITE_CALENDAR, POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED, FOREGROUND_SERVICE, VIBRATE, SCHEDULE_EXACT_ALARM, AD_ID + ACCESS_ADSERVICES_* (Firebase reklam/attribution).

## 5. "Daha iyi/stabil/hızlı" için ilk gözlemler
- API sözleşmesi net ve basit (GET + method adı). Yeni istemci bu 58 metoda doğrudan konuşabilir; önce anonim metotlarla (yemek, eczane, ring, duyuru) PoC yapılabilir — kimlik gerekmez.
- Dinamik içerik sunucuda: `PortalServicesGetMenuItemList` ve `GetWidgetDesignInformationV243` menüyü/dashboard'u sürüyor → UI'yi yeniden tasarlarken bu "server-driven UI"yı ya taklit et ya da sadece veriyi kullanıp kendi Material düzenini kur.
- Radyo stream HTTP cleartext ve tek IP'ye bağlı (kırılgan). Yeni istemcide yeniden deneme/HLS kontrolü gerekebilir.
- Auth akışının detayı (Token/SecurityId nasıl alınıyor): §5b.

## 5b. Mobil API login (CANLI DOĞRULANDI 12-13)
- `method=LoginSessionEncoded` + `UserName=base64(user)`, `Password=base64(pass)`, `SecurityId=<cihaz id, 16 hex>`, `DeviceName`, `DeviceModel`, `OSType` (0=android,1=ios), `Locale`. Token/SecurityId gönderilmez.
- Yanıt `Session`: IsAuthenticated, Token (64 hex), ValidUntil `/Date(ms)/` (~31 gün), FirstName/LastName, ITUMail, ITUNumber, UnitName, PersonObjectId, ContactList...
- Sonraki authed çağrılar: `Token=<Session.Token>&SecurityId=<login'de gönderilen cihaz id>`.
- Resmi app şifreyi saklamıyor, sadece Session'ı (redux-persist `auth`). Kullanıcılar yılda bir kez giriş yaptıklarını söylüyor → sunucu ValidUntil'i ya uygulamıyor ya kaydırıyor. Bizim app: Session + bilgiler SecureStore'da, her açılışta sessiz yeniden login.
- Doğrulanan authed yanıtlar: NinovaGetirKisiYaklasanOdevlerV2 → `OdevList[]{OdevId, DersKodu, DersAdi, CRN, OdevBaslik, OdevAciklama, OdevTeslimBaslangic, OdevTeslimBitis, DosyaList[]{DosyaAdi, Path}, DetailQuery}`; GetCardBalanceList → `CardList[]{Bakiye(string), KartTipi, KartTipiId, KartNumarasi, BirimAdi}`; NinovaGetKisiSinifList → `SinifList[]`; GetPersonNotificationList → `NotificationList[], CountAll, CountUnread, TagNameList, TagColorList`. GetPersonNextLessonV2 / NextFinalV2 → StatusCode=1 (veri yok).

## 6. Kimlik doğrulama (SSO) ve Ninova ödev yükleme
Kendi hesabımızla canlı yakalamadan çıkarılan akış. **Not: mobil `service.aspx` değil, Ninova web'inin kendi akışı.**

### SSO — ITU Giriş V3
- Merkezi kimlik: `https://girisv3.itu.edu.tr/Login.aspx` (ASP.NET WebForms).
- Ninova login'e girince `ninova.itu.edu.tr/Login.aspx?ReturnUrl=...` → `girisv3.itu.edu.tr/Login.aspx?subSessionId=...&currentURL=<ninova login url>`.
- Login POST (form-urlencoded) alanları: `__VIEWSTATE`, `__VIEWSTATEGENERATOR`, `__EVENTVALIDATION`, `__EVENTTARGET`, `__EVENTARGUMENT`, `ctl00$ContentPlaceHolder1$hfAppName=Ninova`, `hfToken/hfVerifier/hfCode/hfState` (Ninova'da **boş** → PKCE değil, düz cookie SSO), `ctl00$ContentPlaceHolder1$tbUserName`, `...$tbPassword`, `...$btnLogin=Giriş / Login`.
- VIEWSTATE/EVENTVALIDATION her istekte login sayfasının GET'inden taze alınmalı.
- Başarıda set edilen cookie'ler: **`ITUGirisV3`** (SSO auth token, ~2KB, muhtemelen httpOnly) + `ASP.NET_SessionId` (Ninova'ya bağlı). Bu ikisi birlikte authed Ninova oturumu.

### Ödev yükleme (OdevGonder)
- Dostane rota: `GET/POST https://ninova.itu.edu.tr/Sinif/{eId}.{sinifId}/Odev/{odevId}/OdevGonder`
- Gerçek sayfa: `/members/ogrenci.sinif.odev.gonder.aspx?eId={eId}&sinifId={sinifId}&odevId={odevId}&g=1`
- Oturumsuz → 302 `Login.aspx`. Yani önce SSO şart.
- Yükleme = `POST /Sinif/{eId}.{sinifId}/Odev/{odevId}/OdevGonder`, `enctype=multipart/form-data`. Çözülen alanlar:
  - Dosya: `ctl00$ContentPlaceHolder1$gvOdevDosyaTipleri$ctl{NN}$fuUpload` (satır başına bir dosya tipi; örnekte `ctl02`, sadece `*.pdf`, toplam max 50 MB).
  - Gönder: ayrı submit yok → LinkButton. POST'ta `__EVENTTARGET=ctl00$ContentPlaceHolder1$lbEkle`, `__EVENTARGUMENT=`.
  - Gizli alanlar (sayfadan taze): `__VIEWSTATEFIELDCOUNT`, `__VIEWSTATE`,`__VIEWSTATE1`,`__VIEWSTATE2`(FIELDCOUNT kadar parça), `__VIEWSTATEGENERATOR`, `__VIEWSTATEENCRYPTED`(boş). **`__EVENTVALIDATION` yok.**
  - charset iso-8859-9; yeni yükleme öncekini siler; teslim bitişinden sonra reddedilir.
  - Çalışan istemci: `app/scripts/ninova.mjs` (cookie tabanlı, dry-run + --submit).

### Dosya indirme (CANLI DOĞRULANDI 12-13)
- **Kaynak dosyalar (web login YOK):** mobil `NinovaCreateFileSystemToken` (authed) → `Token` (64 hex). URL = `DosyaList[].Path` (http→https) + fsToken + `/odev/` + `OdevId` → 200, `Content-Disposition: attachment; filename=...`. Resmi app'teki `gotoNinovaFile(base, token, id)` = `base + token + '/odev/' + id`. **12-18'den beri bozuk:** bu URL `http://ninova.itu.edu.tr`'ye 302 veriyor (Android cleartext'i reddeder). Uygulama artık ödev sayfasındaki linki kullanıyor: `/Sinif/{DersId}.{SinifId}/Odev/{OdevId}?g{Path'in son segmenti}` (web oturumu ile → 200 PDF).
- **"Yüklediğiniz ödev dosyalarını indirin"** (`pnOdevIndir` paneli, salt-okunur): ödev sayfasına (`/Sinif/{dersId}.{sinifId}/Odev/{odevId}`) form-urlencoded POST, sayfanın tüm hidden alanları + `__EVENTTARGET=ctl00$ContentPlaceHolder1$lbOdevDosyalar`. Yanıt `application/zip`, `filename=HW-7.zip`, içi `{ogrenciNo}/{dosyaId}.pdf`. Yüklenen PDF ile SHA-256 birebir aynı çıktı.
- Mobil `DetailQuery` = `&DersId=..&SinifId=..&OdevId=..` → web yolu `/Sinif/{DersId}.{SinifId}/Odev/{OdevId}`.

### Ninova web login (düz HTTP, CANLI DOĞRULANDI)
- GET `ninova/Login.aspx?ReturnUrl=/Kampus1` → girisv3 formu (`cookieAdded=true` sonrası) → formun tüm hidden alanları + tbUserName/tbPassword/btnLogin ile POST → Ninova `ITUGirisV3` set eder. Captcha yok.
- **TUZAK: User-Agent gerçek bir tarayıcı gibi olmalı.** Çıplak `Mozilla/5.0` (ve muhtemelen okhttp) ile Ninova cookie'yi yok sayar, `/Kampus1 ↔ Login.aspx ↔ girisv3` sonsuz döngüye girer. Tam Chrome UA ile çalışıyor.
- Referans: https://github.com/AtaTrkgl/itu-sdk (Python; girisv3 HTTP login, Ninova sayfa haritası, Kepler/OBS JWT API). Upload ve `lbOdevDosyalar`'ı çözememişler (lbOdevDosyalar'ı upload sanıyorlar).

### Uygulamadaki auth mimarisi (son hali)
- **Mobil API:** `LoginSessionEncoded` → Token. Kullanıcı adı/şifre cihazda SecureStore'da (Android Keystore); her açılışta token sessizce yenilenir.
- **Web siteleri (Ninova, Kepler/OBS, Kampüs Kart):** hepsi girisv3 SSO. WebView/cookie kütüphanesi gerekmedi: düz HTTP ile girisv3 formu doldurulur, native cookie jar (OkHttp ↔ `CookieManager`) oturumu taşır. Kod: `app/src/api.ts` (`webLogin`).
- **Tuzak 2:** girisv3 gizli alanları HTML entity'li (ör. `hfAppName` = `Öğrenci&#32;…`). Çözülmeden geri gönderilirse `Error.aspx` döngüsü.
- **Tuzak 3: birden fazla öğrenci kaydı (yatay geçiş, ÇAP).** Girişten sonra kayıt seçtiren bir sayfa çıkar; seçilmeden JWT/oturum yok. OBS'de kendi host'unda: `/login/SelectIdentity` → kart başına Seviye/Bölüm/Öğrenci No/Durum tablosu + `/login/SetIdentity?id=…&yetkiAnahtari=ogrenci&ogrNo=…` (itu-sdk ve itu-mcp'nin gerçek sayfadan notları). girisv3'te `/Login.aspx?identityGuid=…` bağlantıları (tek kaynak: kececi24/itu-ders-bot; **sayfa canlı görülmedi**, Kampüs Kart'ın bunu kullandığı tahmin). Seçim: `logic.ts` `pickIdentity`.

## 7. Kepler (OBS) notları
`obs.itu.edu.tr/ogrenci/` → girisv3 → `GET /ogrenci/auth/jwt` (ham JWT, ~5.4 saat) → `Authorization: Bearer` ile `/api/ogrenci/*`: `DonemListesi`, `AkademikDurum/{donemId}`, `Sinif/SinifHarfNotuListesi/{donemId}`, `sinif/KayitliSinifListesi/{donemId}`, `Sinif/SinifDonemIciNotListesi/{sinifId}` (sayılar string gelir). Not giriş tarihi API'de yok.

## 8. Kampüs Kart (kampuskart.itu.edu.tr, Utarit)
`/User/LoginITU` → girisv3. Ana sayfada bakiye tablosu + `FORM_PARA_YUKLEME` (ID, ID_HASH, KARTNO, YUKLEME_MIN, `__RequestVerificationToken`). Yükleme: `POST /Kart/Odeme` (ISLEM=ParaYukle, TUTAR) → `/Kart/ParaYukle?GUID` → `/Payment?PAYMENT_GUID` → banka 3D sayfası (uygulama bunu WebView'de açar, kart verisine dokunmaz). Yarım kalan 3D işlemi "Bekleyen Provizyon" bırakır ve bir süre yeni yüklemeyi engeller.

## 9. Yemekhane ve ring
- `GetDailyFoodMenuByDate(Day=YYYY-MM-DD, MenuTemplateKeyId)`: 0 öğle, 1 akşam, 2 vegan öğle, 3 vegan akşam; ~1 ay ileri. `TotalBesinList` tatlı-salata-meyve-içecek grubundaki **tüm** seçenekleri toplar (oysa biri alınır).
- `GetShuttleInformation`: öğrenci/personel `Rota1/Rota2` saat dizileri (`"9:30"`, `"-"`, `"7:30-9:30 arası sürekli ring"` gibi serbest metin). `GetShuttlePositionList`: canlı araç konumları.
- Radyo "şu an çalıyor": `http://eskiweb.radyo.itu.edu.tr/mobil.php` (kanal başına bir `<h1>`, sıra Klasik/Jazz/Rock; portlar 8097/8090/8095).

## Portal yurt: izin talebi (2026-12-16)
- `apps/yurt/basvuru/izin-talebi-olustur.aspx?assignmentPoolId=N` (RadWindow modal; the 12-14 HTTP 500 is fixed). Flow: type dropdown autopost (`DropDownListVacationTypes`: 2 Evci, 3 Raporlu, 4 Yoklama, 5 İdari; resets dates, 3/5 add `fileUploadSaglikBelgesi`) → POST with `btnCreateDormSubDemand=Kaydet`.
- Telerik date pickers are read from `RadDatePicker{Start,End}Date_dateInput_ClientState` JSON (`valueAsString: yyyy-MM-dd-00-00-00`); posting only the visible text silently files today's date.
- The server does not validate an empty description. Withdraw: `izin-talebi-geri-cek.aspx?assignmentPoolId=N&SubDemandObjectId=ID` + POST `btnEvet=Evet, Sil` (ID from the row's `cancelVacationDemand('ID')`); the row disappears.
