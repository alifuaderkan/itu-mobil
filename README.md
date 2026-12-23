<div align="center">

# İTÜ'm

**İTÜ öğrencileri için gayriresmî, Material You tasarımlı, hızlı bir kampüs uygulaması.**

Ninova'ya ödev yükle (başka uygulamadan **Paylaş** diyerek de), Kepler notlarını ve devamsızlığını gör, finallerini ve mezuniyete kalanı takip et, Kampüs Kart'a para yükle, ringi canlı izle — hepsi tek uygulamada.

[![APK](https://github.com/alifuaderkan/itu-mobil/actions/workflows/apk.yml/badge.svg)](https://github.com/alifuaderkan/itu-mobil/actions/workflows/apk.yml)
[![Son sürüm](https://img.shields.io/github/v/release/alifuaderkan/itu-mobil?label=s%C3%BCr%C3%BCm)](https://github.com/alifuaderkan/itu-mobil/releases/latest)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-blue.svg)](LICENSE)
![Platform](https://img.shields.io/badge/platform-Android-3DDC84?logo=android&logoColor=white)
![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo)

![İTÜ'm](docs/tanitim.png)

### [⬇️ APK'yı indir](https://github.com/alifuaderkan/itu-mobil/releases/latest/download/itu-material.apk)

</div>

> [!IMPORTANT]
> Bu proje **İstanbul Teknik Üniversitesi ile bağlantılı değildir** ve resmî İTÜ Mobil uygulamasının yerine geçmez. Kendi İTÜ hesabınla, İTÜ'nün herkese açık servislerine bağlanır. Kullanım sorumluluğu kullanıcıya aittir.

## Neden?

Resmî uygulama mobil Ninova'da salt-okunur, notlar için tarayıcıya gönderir ve her şeyi birkaç menü derine gömer. İTÜ'm aynı servislere doğrudan bağlanır ve eksik olanları ekler:

| | Resmî İTÜ Mobil | İTÜ'm |
|---|:---:|:---:|
| Ninova'ya ödev yükleme | ❌ | ✅ |
| Başka uygulamadan "Paylaş" ile ödev, dekont, izin belgesi yükleme | ❌ | ✅ |
| Yüklediğin ödev dosyalarını indirme | ❌ | ✅ |
| Ders ve sınıf dosyaları | ⚠️ | ✅ |
| Kepler notları (dönem içi + harf, sınıf ortalaması/sıralama) | Web | ✅ |
| Kampüs Kart bakiye + para yükleme | ❌ | ✅ |
| Yurt borçları + dekont yükleme, izin talebi oluşturma/geri çekme | ❌ | ✅ |
| Devamsızlık, final takvimi, mezuniyete kalan | Web | ✅ |
| GPA simülatörü, boş sınıflar, önşartlar | ❌ | ✅ |
| Yeni not / ödev / duyuru bildirimi, teslim hatırlatması | Kısmen | ✅ |
| Tek seferlik giriş, oturum hiç düşmez | ✅ | ✅ |
| Alt menüyü kendin düzenle | ❌ | ✅ |
| APK boyutu | 88 MB | ~32 MB |

## Ekranlar

| Ana sayfa | Paylaş → yükle | Ninova |
|:---:|:---:|:---:|
| <img src="docs/ana-sayfa.png" width="240"> | <img src="docs/paylas.png" width="240"> | <img src="docs/ninova.png" width="240"> |
| **Kepler** | **Yemekhane** | **Tüm hizmetler** |
| <img src="docs/kepler.png" width="240"> | <img src="docs/yemek.png" width="240"> | <img src="docs/hizmetler.png" width="240"> |

<sub>Görsellerdeki kişi, ders, not, borç ve bakiye bilgileri örnektir; yemek menüsü İTÜ'nün gerçek menüsüdür.</sub>

## Özellikler

- ✨ **Android'in kendi animasyonları** — ekran geçişleri Android 14'ün (AOSP) açılış/kapanış hareketiyle; alt sekmeler, açılan listeler ve yüklenen içerik yumuşak geçişle. Telefonda "Animasyonları kaldır" açıksa hepsi kapanır.
- 📤 **Paylaş ile yükleme** — Dosyalar, WhatsApp, Drive ya da galeride dosyaya **Paylaş → İTÜ'm** de (PDF, fotoğraf, video, Word, Excel, zip…); uygulama nereye yükleneceğini sorar: teslimi açık bir ödev, dekont bekleyen yurt borcu ya da izin belgesi (raporlu / idari izin). Onaylamadan hiçbir şey gönderilmez. (Düz metin `.txt` dosyaları bu yolla alınmaz, uygulama içinden seç.)
- 📚 **Ninova** — tüm derslerin ödev, duyuru ve mesaj panoları tek akışta (ara, derse göre süz, sırala, yeni mesajları gör, konu aç, cevap yaz); bir ya da birkaç dosya seç → ödevi yükle (uzantı, 50 MB ve PDF imzası göndermeden önce denetlenir); yüklediklerini zip olarak indir; ders/sınıf dosyaları klasör klasör; dosya ve klasörleri işaretleyip ya da tümünü zip olarak indir.
- 🎓 **Kepler** — GNO, dönem ortalaması, dönem içi notlar (ağırlık, sınıf ortalaması, sıralama), dönem dönem harf notları, ders saatleri ve derslikler. Yatay geçiş yaptıysan aktif öğrenci kaydın kendiliğinden seçilir.
- 📋 **Devamsızlık** — her dersin katılım yüzdesi ve %70 sınırına göre **kaç saat daha devamsızlık hakkın kaldığı**; en riskli ders en üstte.
- 📝 **Final takvimi** — yaklaşan finaller tarih, saat, derslik ve kalan günle.
- 💺 **Sınav salonu** — bölümün salon listesi PDF'inin (ya da duyuru sayfasının) bağlantısını ver, numaranın salonunu ve sıra numarasını bulsun; PDF cihazda taranır.
- 🎓 **Mezuniyet** — tamamlanan / gereken kredi, ders, İngilizce kredi ve staj günü; kalan dersler yarıyıla göre, bu dönem aldıkların işaretli; transkripti PDF olarak aç veya paylaş. Bölüm değiştirdiysen her programın ayrı sekmesi var.
- 🧮 **GPA simülatörü** — mevcut GNO'nun üstüne planladığın dersleri ve notları ekle, yeni ortalamayı gör.
- 📅 **Akademik takvim** — İTÜ'nün resmî takvimi; yaklaşan tarihler öne, geçmiş istersen.
- 🚪 **Boş sınıflar** — seçtiğin binada şu an ders olmayan derslikler ve ne zamana kadar boş oldukları.
- 🔗 **Önşartlar** — önce bölümünün ders bağlılıkları diyagram olarak açılır (dönem dönem sütunlar, ok = önşart; bir derse dokun, bağlantıları öne çıksın). Bölümün otomatik seçilir; ÇAP yapıyorsan iki bölümü de görürsün, yatay geçiş yaptıysan önce güncel bölümün gelir, istediğin bölümü elle de seçebilirsin. "Liste"ye geçince eski görünüm: ders kodunu yaz, önşartları minimum notlarıyla gör ("biri yeterli" / "gerekli" grupları), dokunup o derse geç; dersi verince hangi derslerin açıldığını da gör.
- 💳 **Kampüs Kart** — yemekhane bakiyesi ana sayfanın en üstünde; bankanın 3D Secure sayfasıyla para yükleme (kart bilgilerin uygulamadan geçmez); kütüphane cezası, spor tesisi ödemeleri.
- 🛏️ **Yurt** — aylık borçlar, her borcun dekontu yüklendi mi, onay bekleyen dekontlar ve izinler (portalla birebir); dekontu olmayan borca fotoğraf/PDF olarak dekont yükleme; izin talebi oluşturma (evci, raporlu, idari, yoklama) ve bekleyen talebi geri çekme.
- 🍽️ **Yemekhane** — 1 ay ileriye öğle/akşam/vegan menü, kalori ve makrolar, alerjenler, yemeğe özel ikonlar; toplam kalori seçtiğin tatlı/salata/içeceğe göre hesaplanır.
- 🚌 **Ring** — sıradaki sefer, tam sefer çizelgesi ve araçların canlı konumu: rotaya oturan, konumlar arasında akıcı ilerleyen işaretler ve sonraki durağa varış süresi.
- 🔔 **Bildirimler** — İTÜ bildirimleri (tam metin, okundu / tümünü okundu), arka planda yeni not-ödev-duyuru kontrolü, teslimden 1 gün önce hatırlatma (ödevi yüklediysen gelmez).
- 🗺️ **Harita**, 📻 **İTÜ Radyo** (şu an çalan parça ile), 🔎 **Rehber**, 💊 **Nöbetçi eczane**, ❓ **Yardım (SSS)**, 🚨 **Acil durum telefonları**, 🔗 İTÜ bağlantıları.
- ⬆️ **Uygulama içi güncelleme** — küçük değişiklikler ~2 MB'lık imzalı güncelleme olarak açılışta kendiliğinden gelir; büyük sürümler GitHub Releases'ten indirilip kurulur.
- 🎨 Material 3 Expressive: kutu (bento) düzeninde, blokları açıp kapatıp sıralayabildiğin ana sayfa (kart, teslim, GNO, bildirim, yemek, ödevler, kısayollar, bugünün dersleri, duyurular, yurt, takvim, ring, final, devamsızlık) ve alttan kayan "Tüm hizmetler" sayfası; yüzen alt menü, her modülün kendi canlı rengi (duvar kağıdı rengiyle uyumlanır), açık/koyu tema, 16 renk paleti (Material You dahil; kedi modunun rengi ayrı seçilir), alt menüyü seç ve sırala, çevrimdışıyken son veriler (internet yokken ekranın üstünde uyarı çıkar). Yüklenirken boş yazı yerine iskelet, hata olunca Türkçe ve anlaşılır mesaj + tekrar dene; yeniden tasarlanmış giriş ekranı; alt menüde olmayan ekranlarda geri oku; okunaklı yurt borç/izin kartları; gece gözü yormayan koyu tema renkleri.

## Kurulum

1. [Son APK'yı indir](https://github.com/alifuaderkan/itu-mobil/releases/latest/download/itu-material.apk) ve kur (Android "bilinmeyen kaynak" izni ister).
2. İTÜ kullanıcı adın ve şifrenle bir kez giriş yap. Bilgiler yalnızca cihazında, Android Keystore ile şifreli saklanır; İTÜ dışında hiçbir sunucuya gitmez.

Çoğu güncelleme kendiliğinden gelir: uygulama arka planda ~2 MB indirir, bir sonraki açılışta yeni sürüm açılır. Yeni bir APK gerektiğinde uygulama açılışta haber verir; yenilikleri gösterip tek dokunuşla indirir ve kurar (Ayarlar → Güncellemeleri denetle). Güncellemeler eski sürümün üzerine kurulur, oturum gitmez.

## Geliştirme

```bash
cd app
npm install
npx expo start          # Expo Go ile telefonda aç (Node >= 22.13); "Paylaş" ile alma için APK gerekir
npx tsc --noEmit        # tip kontrolü
node scripts/test.mjs   # testler: ayrıştırıcılar, GPA, devamsızlık, bildirim, yükleme, paylaşılan dosya, API önbelleği
```

`main`'e her push'ta [GitHub Actions](.github/workflows/apk.yml) yerel parmak izine bakar: yalnız JS değiştiyse [expo-updates](https://docs.expo.dev/versions/latest/sdk/updates/) güncellemesini imzalayıp Cloudflare Worker'a ([ota/](ota/)) yükler; yerel kod değiştiyse imzalı bir release APK derleyip Releases'e yayınlar. Güncellemeleri imzalayan özel anahtar yalnız CI secret'ında durur; uygulama `app/certs/certificate.pem` ile doğrular.

### Yapı

```
app/src/                   her işlev tek dosya (KISS)
├─ app.tsx                 iskelet: giriş, "Tüm hizmetler" alt sayfası (yan menü yerine) + seçilebilir alt menü, modül listesi, tema
├─ api.ts                  İTÜ servisleri: mobil API (58 metot, çevrimdışı önbellek), giriş + SecureStore,
│                          girisv3 SSO, Ninova, Kepler, Kampüs Kart, portal, itu-helper verisi
├─ logic.ts                saf kod (RN'siz, testli): HTML ayrıştırıcılar, GPA, devamsızlık, yemek ikonları…
├─ ui.tsx                  ortak parçalar: başlık, gruplu liste, hareket, WebView, harita
├─ share.tsx               başka uygulamadan "Paylaş" ile gelen dosya: nereye yükleneceğini sorar, yükler
├─ home.tsx  ninova.tsx  kepler.tsx  campus.tsx  notifications.tsx  settings.tsx   ekranlar
app/scripts/               test.mjs, canlı API CLI araçları, OTA yayınlama, uygulama ikonu (icon.mjs)
```

İTÜ servislerinin nasıl çalıştığına dair notlar: [REVERSE_ENGINEERING.md](REVERSE_ENGINEERING.md).

### Teşekkür

- [AtaTrkgl/itu-sdk](https://github.com/AtaTrkgl/itu-sdk) — girisv3 ve Kepler API notları.
- **Mustafa Polat** — [İTÜ SuperApp](https://github.com/pltmustafa/ITU-SuperApp). Devamsızlık, final takvimi, mezuniyet / transkript, GPA simülatörü, akademik takvim, boş sınıflar ve önşartlar fikirleri ile ilgili OBS uç noktaları onun uygulamasından öğrenildi (kod kopyalanmadı, kendimiz yazdık).
- [itu-helper/data](https://github.com/itu-helper/data) — boş sınıflar ve önşartlar için ders programı ve katalog verisi.
- **Muhlis Anıl Özkan** ([manil-max](https://github.com/manil-max/itu-mobil)) — çoklu dosya ödev yükleme, sınav salonu araması ve ringin rotaya oturtulup varış süresi gösterilmesi onun fork'undan alındı (kodu yeni dosya yapısına taşındı).
- [Expo](https://expo.dev), [React Native Paper](https://reactnativepaper.com), [Leaflet](https://leafletjs.com) ve [OpenStreetMap](https://www.openstreetmap.org) katkıcıları. Ring rota çizgisi (`app/src/ringRoute.json`) © OpenStreetMap katkıcıları, [ODbL](https://opendatacommons.org/licenses/odbl/) altında; sadeleştirilmiş türev veridir.

## Lisans

[MIT](LICENSE)
