import { ActivityIndicator, BottomNavigation, Button, Icon, MD3DarkTheme, MD3LightTheme, PaperProvider, Snackbar, Text, TextInput, useTheme } from 'react-native-paper';
import { type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, KeyboardAvoidingView, ScrollView, StyleSheet, useColorScheme, View } from 'react-native';
import { getYurt, ituLive, kartView, type LoginSession, pruneCache, purgeCache, restore, swr, warmNinovaFiles, signIn, signOut } from './api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { HomeScreen, KampusKartScreen, ProfileScreen, ServicesSheet } from './home';
import { NinovaScreen } from './ninova';
import { AttendanceScreen, fetchKepler, ExamSeatScreen, FinalsScreen, GpaScreen, GradesScreen, GraduationScreen, PrereqScreen } from './kepler';
import { CalendarScreen, DirectoryScreen, EmergencyScreen, FoodScreen, HelpScreen, LinksScreen, MapScreen, PharmacyScreen, RadioScreen, RoomsScreen, ShuttleScreen, YurtScreen } from './campus';
import { NotificationsScreen, setNotifications } from './notifications';
import { ShareSheet } from './share';
import * as Updates from 'expo-updates';
import { checkUpdate, type Release, SettingsProvider, SettingsScreen, UpdateDialog, useSettings } from './settings';
import Animated from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackCtx, BarInset, DrawerCtx, EMPHASIZED_RN, type Hue, haptic, humanError, Kitty, ModuleIcon, screenEnter } from './ui';
import { bumpUsage, isoDay, prefetch, rankedUsage, type Usage } from './logic';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { createMaterial3Theme, getMaterial3Theme, isDynamicThemeSupported, type Material3Scheme } from '@pchmn/expo-material3-theme';
import { StatusBar } from 'expo-status-bar';

// ─── theme ───────────────────────────────────────────────────────────────────────────────────────────────
// ITU brand blue: the Material 3 seed of the İTÜ palette and the fallback for dynamic color.
const ITU_SEED = '#004B93';

// Color choices (Ayarlar › Görünüm), for the normal and the cat look. `seed` grows into a full tonal palette; `accent` becomes
// the tertiary color, so tiles aren't all one hue. No seed = Material You (the phone's wallpaper colors).
// `true` keeps a muted seed muted (M3 would turn brown into orange and gray into blue).
export const PALETTES: [key: string, title: string, seed?: string, accent?: string, muted?: boolean][] = [
  ['dynamic', isDynamicThemeSupported ? 'Material You' : 'Material'], ['itu', 'İTÜ', ITU_SEED, '#F4511E'],
  ['civit', 'Çivit', '#3F51B5', '#FFB300'], ['turkuaz', 'Turkuaz', '#00838F', '#FF7043'],
  ['custom', 'Zümrüt', '#0E7C66', '#E0A100'], ['orman', 'Orman', '#2E7D32', '#F9A825'],
  ['zeytin', 'Zeytin', '#6B7F1E', '#C0562B'], ['bal', 'Bal', '#C99700', '#00796B'],
  ['ginger', 'Zencefil', '#E8833A', '#616134'], ['kahve', 'Kahve', '#795548', '#00897B', true],
  ['nar', 'Nar', '#C62828', '#00838F'], ['gul', 'Gül', '#C2185B', '#F9A825'],
  ['fusya', 'Fuşya', '#D81B8C', '#5E35B1'], ['murdum', 'Mürdüm', '#8E24AA', '#F9A825'],
  ['lavanta', 'Lavanta', '#7E57C2', '#E91E63'], ['grafit', 'Grafit', '#546E7A', '#FF7043', true],
];

// Built on first use and kept: generating a palette is slow enough on a phone to notice when done for all of them.
const schemes = new Map<string, { light: Material3Scheme; dark: Material3Scheme }>();
export function schemeOf(key: string) {
  const [k, , seed, accent, muted] = PALETTES.find((p) => p[0] === key) ?? PALETTES[0];
  let s = schemes.get(k);
  if (!s) {
    s = seed ? createMaterial3Theme(seed, { colorFidelity: muted }) : getMaterial3Theme(ITU_SEED);
    if (accent) {
      const a = createMaterial3Theme(accent, { colorFidelity: true });
      const add = (x: Material3Scheme, w: Material3Scheme) => ({ ...x, tertiary: w.primary, onTertiary: w.onPrimary, tertiaryContainer: w.primaryContainer, onTertiaryContainer: w.onPrimaryContainer });
      s = { light: add(s.light, a.light), dark: add(s.dark, a.dark) };
    }
    if (k === 'itu') s.light.primary = ITU_SEED; // the exact brand blue
    schemes.set(k, s);
  }
  return s;
}

// ─── LoginScreen ─────────────────────────────────────────────────────────────────────────────────────────
// First thing a student sees: brand mark, one sentence on what happens to the password, two fields, one big button.
export function LoginScreen({ onDone }: { onDone: (s: LoginSession) => void }) {
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const passRef = useRef<any>(null); // Paper's TextInput ref type doesn't expose focus() cleanly
  const ready = !!user.trim() && !!pass && !busy;

  const submit = async () => {
    if (!ready) return;
    setBusy(true); setErr(null);
    try { const s = await signIn(user.trim().replace(/@itu\.edu\.tr$/i, ''), pass); haptic.confirm(); onDone(s); }
    catch (e) { setErr(humanError(e) || 'Giriş başarısız'); haptic.reject(); }
    finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: c.background }]} behavior="padding">
      <ScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <Brand />
        <View style={styles.titles}>
          <Text variant="displaySmall" style={[styles.title, { color: c.onBackground }]} accessibilityRole="header">İTÜ'm</Text>
          <Text variant="bodyLarge" style={{ color: c.onSurfaceVariant }}>Ninova, Kepler, yemekhane, ring ve fazlası tek uygulamada. İTÜ hesabınla bir kez giriş yap.</Text>
        </View>
        <View style={styles.form}>
          <TextInput mode="outlined" label="Kullanıcı adı" accessibilityLabel="Kullanıcı adı" value={user} onChangeText={setUser} left={<TextInput.Icon icon="account-outline" />}
            autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" returnKeyType="next"
            onSubmitEditing={() => passRef.current?.focus()} submitBehavior="submit" right={<TextInput.Affix text="@itu.edu.tr" />} />
          <TextInput ref={passRef} mode="outlined" label="Şifre" accessibilityLabel="Şifre" value={pass} onChangeText={setPass} secureTextEntry={!show} left={<TextInput.Icon icon="lock-outline" />}
            autoComplete="password" textContentType="password" returnKeyType="go" onSubmitEditing={submit}
            right={<TextInput.Icon icon={show ? 'eye-off' : 'eye'} onPress={() => setShow(!show)} accessibilityLabel={show ? 'Şifreyi gizle' : 'Şifreyi göster'} />} />
          {!!err && (
            <View style={[styles.err, { backgroundColor: c.errorContainer }]} accessibilityRole="alert" accessibilityLiveRegion="assertive">
              <Icon source="alert-circle-outline" size={20} color={c.onErrorContainer} />
              <Text variant="bodyMedium" style={[styles.flex, { color: c.onErrorContainer }]}>{err}</Text>
            </View>
          )}
          <Button mode="contained" onPress={submit} loading={busy} disabled={!ready} contentStyle={styles.cta} labelStyle={styles.ctaLabel}>
            {busy ? 'Giriş yapılıyor' : 'Giriş yap'}
          </Button>
        </View>
        <View style={styles.note}>
          <Icon source="shield-lock-outline" size={18} color={c.onSurfaceVariant} />
          <Text variant="bodySmall" style={[styles.flex, { color: c.onSurfaceVariant }]}>
            Şifren yalnızca bu cihazda, şifreli depoda saklanır ve sadece İTÜ'nün kendi sunucularına gönderilir.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// App mark: primary squircle with a mortarboard. Also the restore splash.
function Brand({ size = 72 }: { size?: number }) {
  const { colors: c } = useTheme();
  return (
    <View style={[styles.brand, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: c.primary }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Icon source="school" size={size * 0.5} color={c.onPrimary} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, gap: 28, maxWidth: 520, width: '100%', alignSelf: 'center' },
  titles: { gap: 8 },
  title: { fontWeight: '800', letterSpacing: -0.5 },
  form: { gap: 12 },
  err: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12 },
  cta: { height: 56 },
  ctaLabel: { fontSize: 16 },
  note: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  brand: { alignItems: 'center', justifyContent: 'center' },
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24 },
});

// ─── modules ─────────────────────────────────────────────────────────────────────────────────────────────
// Every module of the app. The "Tüm hizmetler" sheet lists all; the user picks up to MAX_TABS for the bottom bar.

export type Ctx = { session: LoginSession; setUnread: (n: number) => void; onSignOut: () => void; go: (k: string) => void; gno: number | null; unread: number };
// group: section title in that sheet (MODULES is ordered by group); '' = top, untitled.
export type Module = { key: string; group: string; hue: Hue; title: string; icon: string; iconActive?: string; render: (c: Ctx) => ReactNode };

export const MODULES: Module[] = [
  { key: 'home', group: '', hue: 'blue', title: 'Ana Sayfa', icon: 'home-outline', iconActive: 'home', render: (c) => <HomeScreen session={c.session} go={c.go} gno={c.gno} unread={c.unread} /> },
  { key: 'notif', group: '', hue: 'pink', title: 'Bildirimler', icon: 'bell-outline', iconActive: 'bell', render: (c) => <NotificationsScreen onUnread={c.setUnread} /> },
  { key: 'ninova', group: 'Dersler', hue: 'orange', title: 'Ninova', icon: 'book-open-outline', iconActive: 'book-open-variant', render: () => <NinovaScreen /> },
  { key: 'kepler', group: 'Dersler', hue: 'indigo', title: 'Kepler', icon: 'school-outline', iconActive: 'school', render: () => <GradesScreen /> },
  { key: 'attendance', group: 'Dersler', hue: 'green', title: 'Devamsızlık', icon: 'account-check-outline', iconActive: 'account-check', render: () => <AttendanceScreen /> },
  { key: 'finals', group: 'Dersler', hue: 'red', title: 'Final Takvimi', icon: 'calendar-clock-outline', iconActive: 'calendar-clock', render: () => <FinalsScreen /> },
  { key: 'seat', group: 'Dersler', hue: 'red', title: 'Sınav Salonu', icon: 'seat-outline', iconActive: 'seat', render: (c) => <ExamSeatScreen studentNo={c.session.ITUNumber} /> },
  { key: 'calendar', group: 'Dersler', hue: 'teal', title: 'Akademik Takvim', icon: 'calendar-month-outline', iconActive: 'calendar-month', render: () => <CalendarScreen /> },
  { key: 'gpa', group: 'Planlama', hue: 'purple', title: 'GPA Simülatörü', icon: 'calculator-variant-outline', iconActive: 'calculator-variant', render: () => <GpaScreen /> },
  { key: 'prereq', group: 'Planlama', hue: 'indigo', title: 'Önşartlar', icon: 'sitemap-outline', iconActive: 'sitemap', render: () => <PrereqScreen /> },
  { key: 'graduation', group: 'Planlama', hue: 'amber', title: 'Mezuniyet', icon: 'certificate-outline', iconActive: 'certificate', render: () => <GraduationScreen /> },
  { key: 'food', group: 'Kampüs', hue: 'amber', title: 'Yemek', icon: 'silverware', iconActive: 'silverware-fork-knife', render: () => <FoodScreen /> },
  { key: 'kart', group: 'Kampüs', hue: 'teal', title: 'Kampüs Kart', icon: 'credit-card-outline', iconActive: 'credit-card', render: () => <KampusKartScreen /> },
  { key: 'ring', group: 'Kampüs', hue: 'amber', title: 'Ring', icon: 'bus', iconActive: 'bus-side', render: () => <ShuttleScreen /> },
  { key: 'map', group: 'Kampüs', hue: 'green', title: 'Harita', icon: 'map-outline', iconActive: 'map', render: () => <MapScreen /> },
  { key: 'rooms', group: 'Kampüs', hue: 'green', title: 'Boş Sınıflar', icon: 'door-open', render: () => <RoomsScreen /> },
  { key: 'yurt', group: 'Kampüs', hue: 'purple', title: 'Yurt', icon: 'bed-outline', iconActive: 'bed', render: () => <YurtScreen /> },
  { key: 'directory', group: 'Rehber ve yardım', hue: 'blue', title: 'Rehber', icon: 'account-search-outline', iconActive: 'account-search', render: () => <DirectoryScreen /> },
  { key: 'links', group: 'Rehber ve yardım', hue: 'teal', title: 'Bağlantılar', icon: 'link-variant', render: () => <LinksScreen /> },
  { key: 'radio', group: 'Rehber ve yardım', hue: 'pink', title: 'Radyo', icon: 'radio', render: () => <RadioScreen /> },
  { key: 'pharmacy', group: 'Rehber ve yardım', hue: 'red', title: 'Eczane', icon: 'medical-bag', render: () => <PharmacyScreen /> },
  { key: 'emergency', group: 'Rehber ve yardım', hue: 'red', title: 'Acil Durum', icon: 'alarm-light-outline', iconActive: 'alarm-light', render: () => <EmergencyScreen /> },
  { key: 'help', group: 'Rehber ve yardım', hue: 'blue', title: 'Yardım', icon: 'help-circle-outline', iconActive: 'help-circle', render: () => <HelpScreen /> },
  { key: 'profile', group: 'Hesap', hue: 'indigo', title: 'Profil', icon: 'account-circle-outline', iconActive: 'account-circle', render: (c) => <ProfileScreen session={c.session} /> },
  { key: 'settings', group: 'Hesap', hue: 'blue', title: 'Ayarlar', icon: 'cog-outline', iconActive: 'cog', render: (c) => <SettingsScreen onSignOut={c.onSignOut} /> },
];

export const byKey = Object.fromEntries(MODULES.map((m) => [m.key, m]));

// ─── MainTabs ────────────────────────────────────────────────────────────────────────────────────────────
const BAR_H = 80; // Paper's MD3 bar height without labels
const BAR_GAP = 12;

// Shell: "Tüm hizmetler" sheet with every module + user-chosen bottom bar.
export function MainTabs({ session, onSignOut }: { session: LoginSession; onSignOut: () => void }) {
  const { settings } = useSettings();
  const theme = useTheme();
  const kitty = useContext(Kitty);
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(settings.tabs[0] ?? 'home');
  const [unread, setUnread] = useState(0);
  const [gno, setGno] = useState<number | null>(null);
  // Start the slow loads now so the tabs open with data. Order = what this user opens most (learned in `usage`): their
  // favourite screens are fetched first, the rest follow a little later. All of it lands in the cache, so screens open ready.
  const usage = useRef<Usage>({}), usageLoaded = useRef(false);
  const learn = (k: string) => { usage.current = bumpUsage(usage.current, k); AsyncStorage.setItem('usage', JSON.stringify(usage.current)).catch(() => {}); };
  useEffect(() => {
    const day = new Date(), iso = isoDay(day);
    const jobs: Record<string, () => unknown> = {
      notif: () => prefetch('notif', () => ituLive.getNotifications()).then((r) => setUnread(r.CountUnread ?? 0), () => {}),
      ninova: () => { prefetch('ninova', () => ituLive.getNinovaFeed()).catch(() => {}); return warmNinovaFiles(); },
      kepler: () => prefetch('kepler', fetchKepler).then((r) => setGno(r.st?.genelNotOrtalamasi ?? null), () => {}),
      food: () => ituLive.getDailyMenu(iso, day.getHours() >= 14 ? 1 : 0),
      yurt: () => getYurt(),
      kart: () => kartView(),
      home: () => Promise.all([kartView(), ituLive.getUpcomingAssignments(), ituLive.getDailyMenu(iso, day.getHours() >= 14 ? 1 : 0)]),
    };
    AsyncStorage.getItem('usage').then((v) => { usage.current = v ? JSON.parse(v) : {}; }, () => {}).then(() => {
      usageLoaded.current = true;
      // Always warm the unread dot and GNO tile; then favourites first, then everything else.
      learn(current); // the screen we started on
      const order = [...new Set([...rankedUsage(usage.current), 'notif', 'kepler', 'ninova', ...Object.keys(jobs)])].filter((k) => jobs[k]);
      order.forEach((k, i) => setTimeout(() => { try { Promise.resolve(jobs[k]()).catch(() => {}); } catch {} }, i < 3 ? 0 : (i - 2) * 1500));
    });
    pruneCache().catch(() => {});
  }, []);
  // Learn: every screen the user lands on counts (the start screen too).
  useEffect(() => {
    if (usageLoaded.current) learn(current);
  }, [current]);
  // Register the background check once per start (also records what's already there, so nothing old fires).
  useEffect(() => { setNotifications(settings.notify).catch(() => {}); }, []);
  const [update, setUpdate] = useState<Release | null>(null);
  useEffect(() => { purgeCache(); checkUpdate().then(setUpdate, () => {}); }, []);
  // An OTA downloaded in the background otherwise only applies on the next cold start; offer it now.
  const { isUpdatePending, downloadedUpdate } = Updates.useUpdates();
  const [otaLater, setOtaLater] = useState(false);
  useEffect(() => setOtaLater(false), [downloadedUpdate?.updateId]); // a newer OTA asks again
  // expo-updates only checks on a cold start; an app resumed from recents would never see new OTAs.
  useEffect(() => {
    if (!Updates.isEnabled) return;
    let busy = false;
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' || busy) return;
      busy = true;
      Updates.checkForUpdateAsync().then((r) => { if (r.isAvailable) return Updates.fetchUpdateAsync(); }).catch(() => {}).finally(() => { busy = false; });
    });
    return () => sub.remove();
  }, []);

  // Back from recents after a while: the mounted screens still show what they loaded then (yesterday's menu), so re-read them.
  useEffect(() => {
    let left = 0;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') left = Date.now();
      if (s !== 'active' || !left || Date.now() - left < 10 * 60e3) return;
      left = 0;
      ituLive.getNotifications().then((r) => setUnread(r.CountUnread ?? 0), () => {});
      swr.listeners.forEach((f) => f());
    });
    return () => sub.remove();
  }, []);

  const tabs = settings.tabs.filter((k) => byKey[k]);
  const routes = useMemo(() => tabs.map((k) => ({
    key: k, title: byKey[k].title, focusedIcon: kitty && k === 'home' ? 'cat' : byKey[k].iconActive ?? byKey[k].icon, unfocusedIcon: kitty && k === 'home' ? 'paw' : byKey[k].icon,
    badge: k === 'notif' && unread > 0,
  })), [tabs.join(), unread, kitty]);
  const tabIndex = tabs.indexOf(current);
  const [lastTab, setLastTab] = useState(tabs[0]);
  const back = useRef(false); // direction of the next screen change, for the AOSP open/close shift
  const go = (k: string) => { back.current = false; if (tabs.includes(current)) setLastTab(current); setCurrent(k); setOpen(false); };
  const ctx: Ctx = { session, setUnread, onSignOut, go, gno, unread };
  // Leave a sheet-only module for the last bottom tab (header arrow and Android back).
  const goBack = () => { back.current = true; setCurrent(tabs.includes(lastTab) ? lastTab : tabs[0]); };
  // Registered once, so whatever opens later (the services sheet, a settings page, a WebModal) gets the back press first.
  const onBack = useRef<() => boolean>(() => false);
  onBack.current = () => { if (tabIndex >= 0) return false; goBack(); return true; };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => onBack.current());
    return () => sub.remove();
  }, []);

  return (
    <DrawerCtx.Provider value={() => setOpen(true)}>
      <KeyboardAvoidingView style={mainTabsStyles.flex} behavior="padding">
        {/* Bottom-bar switches animate inside BottomNavigation; leaving or entering the bar (sheet-only modules) re-keys this view. */}
        <Animated.View key={tabIndex >= 0 ? 'tabs' : current} entering={screenEnter(back.current)}
          style={[mainTabsStyles.flex, { backgroundColor: theme.colors.background }]}>
          {tabIndex >= 0 ? (
            <BottomNavigation navigationState={{ index: tabIndex, routes }} onIndexChange={(i) => { haptic.select(); setCurrent(tabs[i]); }}
              sceneAnimationEnabled sceneAnimationType="shifting" sceneAnimationEasing={EMPHASIZED_RN}
              // Expressive floating pill bar: inverse surface, icons only (labels stay as accessibility labels).
              labeled={false} safeAreaInsets={{ bottom: 0 }}
              // Absolute so screens scroll under it and only the pill itself is opaque; dark pill on light, raised surface on dark.
              barStyle={[mainTabsStyles.bar, { bottom: insets.bottom + BAR_GAP, borderColor: theme.colors.outlineVariant, backgroundColor: theme.dark ? theme.colors.surfaceVariant : theme.colors.inverseSurface }]}
              activeColor={theme.dark ? theme.colors.onPrimary : theme.colors.onPrimaryContainer}
              inactiveColor={theme.dark ? theme.colors.onSurfaceVariant : theme.colors.inverseOnSurface}
              activeIndicatorStyle={{ backgroundColor: theme.dark ? theme.colors.primary : theme.colors.inversePrimary }}
              renderScene={({ route }) => <BarInset.Provider value={BAR_H + BAR_GAP * 2 + insets.bottom}><ModuleIcon.Provider value={{ icon: byKey[route.key].iconActive ?? byKey[route.key].icon, hue: byKey[route.key].hue }}>{byKey[route.key].render(ctx)}</ModuleIcon.Provider></BarInset.Provider>} />
          ) : <BackCtx.Provider value={goBack}><ModuleIcon.Provider value={{ icon: byKey[current].iconActive ?? byKey[current].icon, hue: byKey[current].hue }}>{byKey[current].render(ctx)}</ModuleIcon.Provider></BackCtx.Provider>}
        </Animated.View>
        <ServicesSheet open={open} onClose={() => setOpen(false)} go={go} who={`${session.FirstName} ${session.LastName} · ${session.ITUNumber}`} />
      </KeyboardAvoidingView>
      <BarInset.Provider value={BAR_H + BAR_GAP * 2 + insets.bottom}><ShareSheet /></BarInset.Provider>
      <UpdateDialog release={update} onClose={() => setUpdate(null)} />
      <Snackbar visible={isUpdatePending && !otaLater} onDismiss={() => setOtaLater(true)} duration={Number.MAX_SAFE_INTEGER}
        wrapperStyle={{ bottom: BAR_H + BAR_GAP + insets.bottom }}
        action={{ label: 'Yeniden başlat', onPress: () => { Updates.reloadAsync().catch(() => {}); } }}>Yeni sürüm hazır</Snackbar>
    </DrawerCtx.Provider>
  );
}

const mainTabsStyles = StyleSheet.create({ flex: { flex: 1 }, // zIndex: Paper puts the focused scene at zIndex 1, which (Fabric stacking) covered the absolute bar and ate its taps.
  bar: { position: 'absolute', left: 16, right: 16, borderRadius: 28, overflow: 'hidden', zIndex: 2, elevation: 6, borderWidth: StyleSheet.hairlineWidth }, name: { paddingHorizontal: 28 }, unit: { paddingHorizontal: 28, paddingBottom: 12, opacity: 0.7 } });

// ─── App ─────────────────────────────────────────────────────────────────────────────────────────────────
export function App() {
  const system = useColorScheme();
  const [session, setSession] = useState<LoginSession | null | undefined>(undefined); // undefined = restoring

  const [rejected, setRejected] = useState(false); // saved password refused: cached screens would show old data silently
  useEffect(() => { restore(() => setRejected(true)).then(setSession, () => setSession(null)); }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <SettingsProvider>{(settings) => {
        const dark = settings.theme === 'system' ? system === 'dark' : settings.theme === 'dark';
        const kitty = settings.kitty, base = dark ? MD3DarkTheme : MD3LightTheme; // Paper's extra keys stay
        const theme = { ...base, colors: { ...base.colors, ...schemeOf(kitty ? settings.kittyPalette : settings.palette)[dark ? 'dark' : 'light'] } };
        return (
      <Kitty.Provider value={kitty}>
      <PaperProvider theme={{ ...theme, roundness: 6 }}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <Snackbar visible={rejected && !!session} onDismiss={() => setRejected(false)} duration={Number.MAX_SAFE_INTEGER} wrapperStyle={{ bottom: 100 }}>Şifre değişmiş olabilir: Ayarlar → Çıkış yap, sonra tekrar giriş yap</Snackbar>
        {session === undefined ? (
          <View style={[styles.splash, { backgroundColor: theme.colors.background }]}><Brand size={88} /><ActivityIndicator /></View>
        ) : (
          <Animated.View key={session ? 'main' : 'login'} entering={screenEnter(!session)} style={{ flex: 1 }}>
            {session ? <MainTabs session={session} onSignOut={() => Promise.all([signOut(), setNotifications(false).catch(() => {})]).then(() => { setRejected(false); setSession(null); })} />
              : <LoginScreen onDone={setSession} />}
          </Animated.View>
        )}
      </PaperProvider>
      </Kitty.Provider>
        );
      }}</SettingsProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
