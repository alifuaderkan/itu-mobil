<div align="center">

# İTÜ Material

**İTÜ öğrencileri için gayriresmî, Material You tasarımlı, hızlı bir kampüs uygulaması.**

Ninova'ya ödev yükle, Kepler notlarını gör, Kampüs Kart'a para yükle, ringi canlı takip et — hepsi tek uygulamada.

[![APK](https://github.com/alifuaderkan/itu-mobil/actions/workflows/apk.yml/badge.svg)](https://github.com/alifuaderkan/itu-mobil/actions/workflows/apk.yml)
[![Son sürüm](https://img.shields.io/github/v/release/alifuaderkan/itu-mobil?label=s%C3%BCr%C3%BCm)](https://github.com/alifuaderkan/itu-mobil/releases/latest)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-blue.svg)](LICENSE)
![Platform](https://img.shields.io/badge/platform-Android-3DDC84?logo=android&logoColor=white)
![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo)

![İTÜ Material](docs/tanitim.png)

### [⬇️ APK'yı indir](https://github.com/alifuaderkan/itu-mobil/releases/latest/download/itu-material.apk)

</div>

> [!IMPORTANT]
> Bu proje **İstanbul Teknik Üniversitesi ile bağlantılı değildir** ve resmî İTÜ Mobil uygulamasının yerine geçmez. Kendi İTÜ hesabınla, İTÜ'nün herkese açık servislerine bağlanır. Kullanım sorumluluğu kullanıcıya aittir.

## Neden?

Resmî uygulama mobil Ninova'da salt-okunur, notlar için tarayıcıya gönderir ve her şeyi birkaç menü derine gömer. İTÜ Material aynı servislere doğrudan bağlanır ve eksik olanları ekler:

| | Resmî İTÜ Mobil | İTÜ Material |
|---|:---:|:---:|
| Ninova'ya ödev yükleme | ❌ | ✅ |
| Yüklediğin ödev dosyalarını indirme | ❌ | ✅ |
| Ders ve sınıf dosyaları | ⚠️ | ✅ |
| Kepler notları (dönem içi + harf, sınıf ortalaması/sıralama) | Web | ✅ |
| Kampüs Kart bakiye + para yükleme | ❌ | ✅ |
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

- 📚 **Ninova** — tüm derslerin ödev, duyuru ve mesaj panoları tek akışta (ara, derse göre süz, sırala, yeni mesajları gör, konu aç, cevap yaz); dosya seç → ödevi yükle; yüklediklerini zip olarak indir; ders/sınıf dosyaları klasör klasör.
- 🎓 **Kepler** — GNO, dönem ortalaması, dönem içi notlar (ağırlık, sınıf ortalaması, sıralama), dönem dönem harf notları, ders saatleri ve derslikler.
- 💳 **Kampüs Kart** — yemekhane bakiyesi ana sayfanın en üstünde; bankanın 3D Secure sayfasıyla para yükleme (kart bilgilerin uygulamadan geçmez); kütüphane cezası, spor tesisi ödemeleri.
- 🍽️ **Yemekhane** — 1 ay ileriye öğle/akşam/vegan menü, kalori ve makrolar, alerjenler, yemeğe özel ikonlar; toplam kalori seçtiğin tatlı/salata/içeceğe göre hesaplanır.
- 🚌 **Ring** — sıradaki sefer, tam sefer çizelgesi ve araçların canlı konumu.
- 🔔 **Bildirimler** — İTÜ bildirimleri (okundu / tümünü okundu), arka planda yeni not-ödev-duyuru kontrolü, teslimden 1 gün önce hatırlatma.
- 🗺️ **Harita**, 📻 **İTÜ Radyo** (şu an çalan parça ile), 🔎 **Rehber**, 💊 **Nöbetçi eczane**, ❓ **Yardım (SSS)**, 🚨 **Acil durum telefonları**, 🔗 İTÜ bağlantıları.
- ⬆️ **Uygulama içi güncelleme** — yeni sürüm GitHub Releases'ten indirilip kurulur.
- 🎨 Material 3, açık/koyu tema, kaydırmalı yan menü, alt menüyü seç ve sırala, çevrimdışıyken son veriler.

## Kurulum

1. [Son APK'yı indir](https://github.com/alifuaderkan/itu-mobil/releases/latest/download/itu-material.apk) ve kur (Android "bilinmeyen kaynak" izni ister).
2. İTÜ kullanıcı adın ve şifrenle bir kez giriş yap. Bilgiler yalnızca cihazında, Android Keystore ile şifreli saklanır; İTÜ dışında hiçbir sunucuya gitmez.

Uygulama açılışta yeni sürüm olup olmadığına bakar; varsa yenilikleri gösterip tek dokunuşla indirir ve kurar (Ayarlar → Güncellemeleri denetle). Güncellemeler eski sürümün üzerine kurulur, oturum gitmez.

## Geliştirme

```bash
cd app
npm install
npx expo start          # Expo Go ile telefonda aç (Node >= 22.13)
npx tsc --noEmit        # tip kontrolü
node scripts/test-html.mjs && node scripts/test-board.mjs && node scripts/test-notify.mjs && node scripts/test-food-icons.mjs   # ayrıştırıcı ve ikon testleri
```

`main`'e her push'ta [GitHub Actions](.github/workflows/apk.yml) imzalı bir release APK derler ve Releases'e yayınlar.

### Yapı

```
app/
├─ App.tsx                 giriş → ana iskelet (yan menü + seçilebilir alt menü)
├─ src/api/                İTÜ servis istemcileri
│  ├─ client.ts            mobil API (mobil.itu.edu.tr, 58 metot), çevrimdışı önbellek
│  ├─ auth.ts              giriş, SecureStore, sessiz oturum yenileme
│  ├─ web.ts               girisv3 SSO (Ninova / Kepler / Kampüs Kart için düz HTTP giriş)
│  ├─ ninova.ts  kepler.ts  kampuskart.ts  html.ts
├─ src/screens/            her modül bir ekran; kayıt: src/modules.tsx
├─ src/notify.ts           yerel bildirimler + arka plan kontrolü
└─ scripts/                canlı API denetim/CLI araçları, testler
```

İTÜ servislerinin nasıl çalıştığına dair notlar: [REVERSE_ENGINEERING.md](REVERSE_ENGINEERING.md).

### Teşekkür

- [AtaTrkgl/itu-sdk](https://github.com/AtaTrkgl/itu-sdk) — girisv3 ve Kepler API notları.
- [Expo](https://expo.dev), [React Native Paper](https://reactnativepaper.com), [Leaflet](https://leafletjs.com) ve [OpenStreetMap](https://www.openstreetmap.org) katkıcıları.

## Lisans

[MIT](LICENSE)
