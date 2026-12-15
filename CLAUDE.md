# itu-mobil (İTÜ Material)

Unofficial Material 3 client for İTÜ services. User-facing overview: README.md. How ITU's services work: REVERSE_ENGINEERING.md.

## Layout
- `app/` — Expo SDK 58 + React Native + TypeScript, UI with `react-native-paper` (MD3). Node >= 22.13.
- `.github/workflows/apk.yml` — release APK on every push to `main` touching `app/**`, published as GitHub release `build-N`.

## App structure
- `App.tsx` → GestureHandlerRootView → SettingsProvider (`src/settings.tsx`: bottom-bar tabs, theme, notifications; AsyncStorage) → LoginScreen | MainTabs.
- MainTabs: swipe-in drawer listing every module + BottomNavigation with the user's 2–5 picks. Register new screens in `src/modules.tsx`. Screens use `components/Header` (menu button) and `components/useLoad` (load/refresh/error).
- `src/api/`
  - `client.ts` — mobile API: `GET https://mobil.itu.edu.tr/v2/service/service.aspx?method=<Name>&<sorted params>` → JSON, `StatusCode` 0 = ok. Anonymous calls use `Token=public@itu.edu.tr&SecurityId=public`. Reads are cached in AsyncStorage (`api:*`) as an offline fallback; writes/logins never.
  - `auth.ts` — `LoginSessionEncoded` (base64 creds + per-device SecurityId) → Token. Creds in SecureStore; every app start opens with the saved token and re-logs in silently. Sign-out wipes creds, cache and notification state.
  - `web.ts` — girisv3 SSO walker for web sites (Ninova, Kepler, Kampüs Kart): plain HTTP form post, native cookie jar. Needs a real-browser User-Agent; girisv3 hidden values must be HTML-unescaped.
  - `ninova.ts` (upload, submitted zip, resource/course files), `kepler.ts` (JWT from `/ogrenci/auth/jwt`), `kampuskart.ts` (balance, top-up POST handed to a WebView), `html.ts` (pure parsers).
- `src/notify.ts` — local notifications: expo-background-task (~30 min) diffing ITU notifications/assignments/Kepler grades, plus deadline reminders 24 h ahead. Defined at startup via `index.ts`.
- `components/WebModal` — in-app browser in a Paper Portal (not RN Modal: Android Modals don't resize for the keyboard). WebView auto-downloads are disabled natively by `patches/react-native-webview+*.patch` (Kampüs Kart iframes a PDF on every page).
- `components/LeafletMap` — Leaflet/OpenStreetMap in a WebView, so the APK needs no Google Maps key.

## Checks
- `npx tsc --noEmit`
- `node scripts/test-gpa.mjs` — GPA simulator math; `node scripts/test-ituhelper.mjs [--live]` — empty rooms + prerequisite parsing (itu-helper data); `node scripts/test-attendance.mjs` — remaining absence hours from OBS attendance strings.
- `node scripts/test-html.mjs` — HTML parser fixtures; `node scripts/test-board.mjs` — message board search/sort/unread; `node scripts/test-notify.mjs` — what the background check announces (per-source baselines).
- `node scripts/test-ring.mjs` — ring map-matching (snap, no backward jump, 40 m raw fallback), glide between fixes, stop ETA (`src/ringMatch.ts`; route data `src/ringRoute.json`, OSM/ODbL).
- `node scripts/test-food-icons.mjs [--print]` — every dish in `scripts/fixtures/foods.json` must hit a keyword rule in `src/foodIcons.ts`; refresh the fixture when new dishes appear.
- Live CLIs (need `ITU_USER`/`ITU_PASS`, optional `ITU_PROXY=socks5h://…`): `scripts/check-api.mjs`, `probe.mjs`, `kepler.mjs`, `ninova.mjs` (upload is dry-run unless `--submit`; a re-upload REPLACES the previous submission).
- Phone testing from a remote box: `scripts/dev-tunnel.sh` (Cloudflare quick tunnel + Metro; prints the `exps://` URL for Expo Go).

## APK signing
Release is signed with the key in repo secret `ANDROID_KEYSTORE_B64` (alias `androiddebugkey`, password `android`), copied over the Expo template's `debug.keystore`; `app.config.js` sets versionCode = CI run number so each APK installs over the last. Never commit a keystore. Forks without the secret build with a throwaway debug key.

## Rules
- Never automate the bank 3D step or any payment; never store card data.
- Never wire the panic-alert API (PanicAlert…) or ticket submission.
- Don't test uploads against a real submission without the owner's consent (it replaces the file).
- Never commit personal data (homework, credentials, IDs from a real account).
