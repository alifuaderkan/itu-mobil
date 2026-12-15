<div align="center">

# İTÜ'm

**İTÜ öğrencileri için gayriresmî, Material You tasarımlı, hızlı bir kampüs uygulaması.**

Ninova'ya ödev yükle, Kepler notlarını ve devamsızlığını gör, finallerini ve mezuniyete kalanı takip et, Kampüs Kart'a para yükle, ringi canlı izle — hepsi tek uygulamada.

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
| Yüklediğin ödev dosyalarını indirme | ❌ | ✅ |
| Ders ve sınıf dosyaları | ⚠️ | ✅ |
| Kepler notları (dönem içi + harf, sınıf ortalaması/sıralama) | Web | ✅ |
| Kampüs Kart bakiye + para yükleme | ❌ | ✅ |
| Devamsızlık, final takvimi, mezuniyete kalan | Web | ✅ |
| GPA simülatörü, boş sınıflar, önşartlar | ❌ | ✅ |
| Yeni not / ödev / duyuru bildirimi, teslim hatırlatması | Kısmen | ✅ |
| Tek seferlik giriş, oturum hiç düşmez | ✅ | ✅ |
| Alt menüyü kendin düzenle | ❌ | ✅ |
| Paket boyutu (JS) | 4.4 MB | ~2 MB |

## Ekranlar

| Ana sayfa | Ninova | Kepler | Yemekhane |
|:---:|:---:|:---:|:---:|
| <img src="docs/ana-sayfa.png" width="200"> | <img src="docs/ninova.png" width="200"> | <img src="docs/kepler.png" width="200"> | <img src="docs/yemek.png" width="200"> |

<sub>Görsellerdeki kişi, not ve bakiye bilgileri örnektir; yemek menüsü İTÜ'nün gerçek menüsüdür.</sub>

## Özellikler

- ✨ **Android'in kendi animasyonları** — ekran geçişleri Android 14'ün (AOSP) açılış/kapanış hareketiyle; alt sekmeler, açılan listeler ve yüklenen içerik yumuşak geçişle. Telefonda "Animasyonları kaldır" açıksa hepsi kapanır.
- 📚 **Ninova** — tüm derslerin ödev, duyuru ve mesaj panoları tek akışta (ara, derse göre süz, sırala, yeni mesajları gör, konu aç, cevap yaz); dosya seç → ödevi yükle; yüklediklerini zip olarak indir; ders/sınıf dosyaları klasör klasör.
- 🎓 **Kepler** — GNO, dönem ortalaması, dönem içi notlar (ağırlık, sınıf ortalaması, sıralama), dönem dönem harf notları, ders saatleri ve derslikler.
- 📋 **Devamsızlık** — her dersin katılım yüzdesi ve %70 sınırına göre **kaç saat daha devamsızlık hakkın kaldığı**; en riskli ders en üstte.
- 📝 **Final takvimi** — yaklaşan finaller tarih, saat, derslik ve kalan günle.
- 🎓 **Mezuniyet** — tamamlanan / gereken kredi, ders, İngilizce kredi ve staj günü; kalan dersler yarıyıla göre, bu dönem aldıkların işaretli; transkripti PDF olarak aç veya paylaş.
- 🧮 **GPA simülatörü** — mevcut GNO'nun üstüne planladığın dersleri ve notları ekle, yeni ortalamayı gör.
- 📅 **Akademik takvim** — İTÜ'nün resmî takvimi; yaklaşan tarihler öne, geçmiş istersen.
- 🚪 **Boş sınıflar** — seçtiğin binada şu an ders olmayan derslikler ve ne zamana kadar boş oldukları.
- 🔗 **Önşartlar** — ders kodunu yaz, önşartları minimum notlarıyla gör ("biri yeterli" / "gerekli" grupları), dokunup o derse geç; dersi verince hangi derslerin açıldığını da gör.
- 💳 **Kampüs Kart** — yemekhane bakiyesi ana sayfanın en üstünde; bankanın 3D Secure sayfasıyla para yükleme (kart bilgilerin uygulamadan geçmez); kütüphane cezası, spor tesisi ödemeleri.
- 🍽️ **Yemekhane** — 1 ay ileriye öğle/akşam/vegan menü, kalori ve makrolar, alerjenler, yemeğe özel ikonlar; toplam kalori seçtiğin tatlı/salata/içeceğe göre hesaplanır.
- 🚌 **Ring** — sıradaki sefer, tam sefer çizelgesi ve araçların canlı konumu.
- 🔔 **Bildirimler** — İTÜ bildirimleri (okundu / tümünü okundu), arka planda yeni not-ödev-duyuru kontrolü, teslimden 1 gün önce hatırlatma.
- 🗺️ **Harita**, 📻 **İTÜ Radyo** (şu an çalan parça ile), 🔎 **Rehber**, 💊 **Nöbetçi eczane**, ❓ **Yardım (SSS)**, 🚨 **Acil durum telefonları**, 🔗 İTÜ bağlantıları.
- ⬆️ **Uygulama içi güncelleme** — küçük değişiklikler ~2 MB'lık imzalı güncelleme olarak açılışta kendiliğinden gelir; büyük sürümler GitHub Releases'ten indirilip kurulur.
- 🎨 Material 3 Expressive: kutu (bento) düzeninde ana sayfa — en yakın teslim, GNO, bildirimler tek bakışta; yüzen alt menü, açık/koyu tema, kaydırmalı yan menü, alt menüyü seç ve sırala, çevrimdışıyken son veriler.

## Kurulum

1. [Son APK'yı indir](https://github.com/alifuaderkan/itu-mobil/releases/latest/download/itu-material.apk) ve kur (Android "bilinmeyen kaynak" izni ister).
2. İTÜ kullanıcı adın ve şifrenle bir kez giriş yap. Bilgiler yalnızca cihazında, Android Keystore ile şifreli saklanır; İTÜ dışında hiçbir sunucuya gitmez.

Çoğu güncelleme kendiliğinden gelir: uygulama arka planda ~2 MB indirir, bir sonraki açılışta yeni sürüm açılır. Yeni bir APK gerektiğinde uygulama açılışta haber verir; yenilikleri gösterip tek dokunuşla indirir ve kurar (Ayarlar → Güncellemeleri denetle). Güncellemeler eski sürümün üzerine kurulur, oturum gitmez.

## Geliştirme

```bash
cd app
npm install
npx expo start          # Expo Go ile telefonda aç (Node >= 22.13)
npx tsc --noEmit        # tip kontrolü
node scripts/test-html.mjs && node scripts/test-board.mjs && node scripts/test-notify.mjs && node scripts/test-food-icons.mjs \
  && node scripts/test-gpa.mjs && node scripts/test-ituhelper.mjs && node scripts/test-attendance.mjs   # ayrıştırıcı, ikon, GPA, boş sınıf ve devamsızlık testleri
```

`main`'e her push'ta [GitHub Actions](.github/workflows/apk.yml) yerel parmak izine bakar: yalnız JS değiştiyse [expo-updates](https://docs.expo.dev/versions/latest/sdk/updates/) güncellemesini imzalayıp Cloudflare Worker'a ([ota/](ota/)) yükler; yerel kod değiştiyse imzalı bir release APK derleyip Releases'e yayınlar. Güncellemeleri imzalayan özel anahtar yalnız CI secret'ında durur; uygulama `app/certs/certificate.pem` ile doğrular.

### Yapı

```
app/
├─ App.tsx                 giriş → ana iskelet (yan menü + seçilebilir alt menü)
├─ src/api/                İTÜ servis istemcileri
│  ├─ client.ts            mobil API (mobil.itu.edu.tr, 58 metot), çevrimdışı önbellek
│  ├─ auth.ts              giriş, SecureStore, sessiz oturum yenileme
│  ├─ web.ts               girisv3 SSO (Ninova / Kepler / Kampüs Kart için düz HTTP giriş)
│  ├─ ninova.ts  kepler.ts  kampuskart.ts  portal.ts  html.ts
│  ├─ ituhelper.ts         itu-helper ders verisi (boş sınıflar, önşartlar), 1 gün önbellek
├─ src/screens/            her modül bir ekran; kayıt: src/modules.tsx
├─ src/notify.ts           yerel bildirimler + arka plan kontrolü
└─ scripts/                canlı API denetim/CLI araçları, testler
```

İTÜ servislerinin nasıl çalıştığına dair notlar: [REVERSE_ENGINEERING.md](REVERSE_ENGINEERING.md).

### Teşekkür

- [AtaTrkgl/itu-sdk](https://github.com/AtaTrkgl/itu-sdk) — girisv3 ve Kepler API notları.
- **Mustafa Polat** — [İTÜ SuperApp](https://github.com/pltmustafa/ITU-SuperApp). Devamsızlık, final takvimi, mezuniyet / transkript, GPA simülatörü, akademik takvim, boş sınıflar ve önşartlar fikirleri ile ilgili OBS uç noktaları onun uygulamasından öğrenildi (kod kopyalanmadı, kendimiz yazdık).
- [itu-helper/data](https://github.com/itu-helper/data) — boş sınıflar ve önşartlar için ders programı ve katalog verisi.
- [Expo](https://expo.dev), [React Native Paper](https://reactnativepaper.com), [Leaflet](https://leafletjs.com) ve [OpenStreetMap](https://www.openstreetmap.org) katkıcıları. Ring rota çizgisi (`app/src/ringRoute.json`) © OpenStreetMap katkıcıları, [ODbL](https://opendatacommons.org/licenses/odbl/) altında; sadeleştirilmiş türev veridir.

## Lisans

[MIT](LICENSE)
