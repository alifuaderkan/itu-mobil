# itu-mobil (İTÜ'm)

Unofficial Material 3 client for İTÜ services. User-facing overview: README.md. How ITU's services work: REVERSE_ENGINEERING.md.

## Layout
- `app/` — Expo SDK 58 + React Native + TypeScript, UI with `react-native-paper` (MD3). Node >= 22.13.
- `.github/workflows/apk.yml` — on every push to `main` touching `app/**`: OTA update or full APK (see Updates).
- `ota/` — Cloudflare Worker serving expo-updates manifests/assets from KV.

## App structure (KISS: one file per function, fewest files)
New code goes into the existing file for its function; add a file only for a genuinely new function area.
- `index.ts` → `src/app.tsx` (`App`: GestureHandlerRootView → SettingsProvider → LoginScreen | MainTabs; `MODULES` registry; theme). Also imports `src/notifications.tsx` at startup for the background task definition.
- `src/api.ts` — every network call to ITU:
  - mobile API `GET https://mobil.itu.edu.tr/v2/service/service.aspx?method=<Name>&<sorted params>` → JSON, `StatusCode` 0 = ok, 20 s timeout per call. Anonymous calls use `Token=public@itu.edu.tr&SecurityId=public`. Reads cached in AsyncStorage (`api:*`) as offline fallback; writes/logins never.
  - Cache = stale-while-revalidate everywhere: `ItuClient.call` (reads) and `cached(key, fn)` (web scrapes, `c:*` keys) return the stored copy at once and refresh in the background; when the data differs they notify `swr.listeners` (`useQuiet`/`useLoad`/`Lazy` re-read silently) and the UI animates the diff (`useRowFx` for lists, `Roll` for numbers). Pull-to-refresh bypasses it (`fresh`), and so must a reload right after a write (`y.reload(true)`): a key fetched under 30 s ago (`FRESH`) is not asked again. Live data (`LIVE` regex: Ring positions, notifications, balance) asks the network first. App start prefetches in order of what the user opens most (`usage`, `bumpUsage`).
  - auth: `LoginSessionEncoded` (base64 creds + per-device SecurityId) → Token; creds in SecureStore; silent re-login on start; sign-out wipes creds, cache and notification state.
  - girisv3 SSO walker for web sites (Ninova, Kepler, Kampüs Kart): plain HTTP form post, native cookie jar, real-browser UA, HTML-unescaped hidden values.
    Logins run one at a time (shared cookie jar), same-host callers share one; every request has a 15 s header timeout (FormData uploads excepted). Pages of logged-in sites are read through `sitePage` (`ninovaHtml`/`portalHtml`), which throws on error/login pages; never parse a raw `page()` result as data. Files go into FormData only via `attach` (Expo's fetch rejects RN `{ uri }` parts). Page decisions (`loginStep`) live in logic.ts and are tested.
  - Cache dir files (shared dekonts/zips, picked files) are deleted after a day at start (`purgeCache`) and all at sign-out; `swr.epoch` stops a pre-sign-out refresh from writing back.
  - Ninova (upload, files), Kepler (JWT from `/ogrenci/auth/jwt`), Kampüs Kart (balance, top-up POST handed to a WebView), portal yurt (read + dekont upload keyed by assessment id, verified by re-reading the page), itu-helper data (1-day cache).
- `src/logic.ts` — pure code with NO imports (node tests transpile it directly; deps like fflate are passed in as parameters): HTML parsers, GPA, attendance, board view, food icons, notification diff, itu-helper parsing, prefetch cache, utils. Keep RN/Expo out of it.
- `src/ui.tsx` — shared UI: `Offline` strip (expo-network, inside `Header` and home), `Placeholder` shimmer lines (use instead of "Yükleniyor…" text), `humanError` (re-exported from logic.ts; every caught error shown to the user goes through it), `Header` (module icon via `ModuleIcon` context, back arrow via `BackCtx` for modules opened outside the bottom bar, button that opens the "Tüm hizmetler" sheet, formerly the side drawer), `ListGroup`, `BarSpace`, motion, tones, `useLoad`/`LoadScroll`, `WebModal` (Paper Portal, not RN Modal: Android Modals don't resize for the keyboard; downloads disabled by `patches/react-native-webview+*.patch`), `LeafletMap` (OSM in a WebView, no Google Maps key).
- Screens by feature: `home.tsx` (home, Kampüs Kart, profile), `ninova.tsx`, `kepler.tsx` (grades, attendance, prereqs [diagram default from itu-helper course_plans.txt via a WebView SVG; list = old course search], graduation, GPA, finals), `campus.tsx` (food, Ring, map, rooms, pharmacy, emergency, directory, links, calendar, radio, help, dorm), `notifications.tsx` (screen + background check ~30 min, 24 h deadline reminders; an assignment whose Ninova page shows `lbOdevDosyalar` (uploaded) gets none — only pages of reminders due within 24 h are fetched, at most every `KEPLER_EVERY`, result kept in `notify.state`), `settings.tsx` (settings store, screen, in-app APK update).
- `share.tsx` — files shared from other apps ("Paylaş → İTÜ'm"): `ShareSheet` (in `MainTabs`) asks for the target (open assignment, debt without dekont, leave document), then uses the same confirm + upload as the screens (`confirmOdev`, `confirmDekont`, `IzinDialog`). Receiving = `expo-sharing` (`useIncomingShare`); accepted types are the intent filters in `app.json` (native → APK). No `text/plain`: expo-sharing drops the file of such a share, and links would list us too. `app.config.js` drops the old share intent Android replays on restore/recents.
- App icon: edit `scripts/icon.mjs` and run it (writes every PNG in `assets/`); our own bee, never İTÜ's emblem. Native → APK. README images (`docs/`) show the real UI with sample data: retake them when a pictured screen changes.
- Settings = one short page that fits the screen; long lists live on its sub-pages (`PAGES`). Colors = `PALETTES`/`schemeOf` in `app.tsx`: schemes are built on first use (slow on a phone), so the picker draws seeds. Back press: `MainTabs` registers its handler once, anything opened later registers its own and wins.
- Register new screens in `MODULES` (`src/app.tsx`). `settings.tsx` ↔ `app.tsx` import each other; only use the other's exports inside functions, never at module top level.

## Checks
- `npx tsc --noEmit`
- `node scripts/test.mjs [--live] [--print]` — all pure-logic tests (parsers, board, notify diff, food icons vs `scripts/fixtures/foods.json`, GPA, itu-helper rooms/prereqs, attendance, multi-file upload planning, exam-hall PDF search, ring map-matching/ETA), plus `api.ts` run with faked native modules (cache, sign-out race, error pages, uploads).
- Live CLIs (need `ITU_USER`/`ITU_PASS`, optional `ITU_PROXY=socks5h://…`): `scripts/probe.mjs`, `ninova.mjs` (upload is dry-run unless `--submit`; a re-upload REPLACES the previous submission).
- Phone testing from a remote box: `scripts/dev-tunnel.sh` (Cloudflare quick tunnel + Metro; prints the `exps://` URL for Expo Go).

## Updates
Push to `main` = release; CI runs `tsc` and `scripts/test.mjs` first and stops on failure. Plain HTTP is allowed only for the radio hosts (`app.config.js` network security config).
CI fingerprints native code: unchanged → signed expo-updates OTA to the Cloudflare Worker (`ota/`, KV); changed → full APK release `build-N`. OTA signing key only in secret `OTA_SIGNING_KEY`; app verifies with `app/certs/certificate.pem`.

## APK signing
Release is signed with the key in repo secret `ANDROID_KEYSTORE_B64` (alias `androiddebugkey`, password `android`), copied over the Expo template's `debug.keystore`; `app.config.js` sets versionCode = CI run number so each APK installs over the last. Never commit a keystore. Forks without the secret build with a throwaway debug key.

## Rules
- Never automate the bank 3D step or any payment; never store card data.
- Never wire the panic-alert API (PanicAlert…) or ticket submission.
- Don't test uploads against a real submission without the owner's consent (it replaces the file).
- Never commit personal data (homework, credentials, IDs from a real account).

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
