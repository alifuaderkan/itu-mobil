import { ActivityIndicator, BottomNavigation, Button, Drawer, HelperText, MD3DarkTheme, MD3LightTheme, PaperProvider, Snackbar, Text, TextInput, useTheme } from 'react-native-paper';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useColorScheme, View } from 'react-native';
import { ituLive, type LoginSession, pruneCache, restore, signIn, signOut } from './api';
import { HomeScreen, KampusKartScreen, ProfileScreen } from './home';
import { NinovaScreen } from './ninova';
import { AttendanceScreen, fetchKepler, FinalsScreen, GpaScreen, GradesScreen, GraduationScreen, PrereqScreen } from './kepler';
import { CalendarScreen, DirectoryScreen, EmergencyScreen, FoodScreen, HelpScreen, LinksScreen, MapScreen, PharmacyScreen, RadioScreen, RoomsScreen, ShuttleScreen, YurtScreen } from './campus';
import { NotificationsScreen, setNotifications } from './notifications';
import * as Updates from 'expo-updates';
import { checkUpdate, cleanupApks, type Release, SettingsProvider, SettingsScreen, UpdateDialog, useSettings } from './settings';
import Animated from 'react-native-reanimated';
import { Drawer as DrawerLayout } from 'react-native-drawer-layout';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BarInset, DrawerCtx, EMPHASIZED_RN, ModuleIcon, screenEnter } from './ui';
import { prefetch } from './logic';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useMaterial3Theme } from '@pchmn/expo-material3-theme';
import { StatusBar } from 'expo-status-bar';

// ─── theme ───────────────────────────────────────────────────────────────────────────────────────────────
// ITU brand blue as the Material 3 seed/primary (also the fallback for dynamic color).
export const ITU_SEED = '#004B93';
const ITU = ITU_SEED;

export const lightTheme = {
  ...MD3LightTheme,
  colors: { ...MD3LightTheme.colors, primary: ITU, secondary: '#5B6B7B' },
};

export const darkTheme = {
  ...MD3DarkTheme,
  colors: { ...MD3DarkTheme.colors, primary: '#9FCBFF', secondary: '#B9C6D3' },
};

// ─── LoginScreen ─────────────────────────────────────────────────────────────────────────────────────────
export function LoginScreen({ onDone }: { onDone: (s: LoginSession) => void }) {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true); setErr(null);
    try { onDone(await signIn(user.trim(), pass)); }
    catch (e: any) { setErr(e?.message ?? 'Giriş başarısız'); }
    finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.body}>
        <Text variant="displaySmall" style={styles.title}>İTÜ'm</Text>
        <Text variant="bodyMedium" style={styles.sub}>İTÜ hesabınla bir kez giriş yap.</Text>
        <TextInput mode="outlined" label="Kullanıcı adı" value={user} onChangeText={setUser}
          autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" right={<TextInput.Affix text="@itu.edu.tr" />} />
        <TextInput mode="outlined" label="Şifre" value={pass} onChangeText={setPass} secureTextEntry={!show}
          autoComplete="password" textContentType="password" onSubmitEditing={submit}
          right={<TextInput.Icon icon={show ? 'eye-off' : 'eye'} onPress={() => setShow(!show)} accessibilityLabel="Şifreyi göster" />} />
        <HelperText type="error" visible={!!err}>{err}</HelperText>
        <Button mode="contained" onPress={submit} loading={busy} disabled={busy || !user || !pass}>Giriş yap</Button>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontWeight: '700' },
  sub: { opacity: 0.7, marginBottom: 12 },
});

// ─── modules ─────────────────────────────────────────────────────────────────────────────────────────────
// Every module of the app. The side drawer lists all; the user picks up to MAX_TABS for the bottom bar.

export type Ctx = { session: LoginSession; setUnread: (n: number) => void; onSignOut: () => void; go: (k: string) => void; gno: number | null; unread: number };
export type Module = { key: string; title: string; icon: string; iconActive?: string; render: (c: Ctx) => ReactNode };

export const MODULES: Module[] = [
  { key: 'home', title: 'Ana Sayfa', icon: 'home-outline', iconActive: 'home', render: (c) => <HomeScreen session={c.session} go={c.go} gno={c.gno} unread={c.unread} /> },
  { key: 'ninova', title: 'Ninova', icon: 'book-open-outline', iconActive: 'book-open-variant', render: () => <NinovaScreen /> },
  { key: 'kepler', title: 'Kepler', icon: 'school-outline', iconActive: 'school', render: () => <GradesScreen /> },
  { key: 'attendance', title: 'Devamsızlık', icon: 'account-check-outline', iconActive: 'account-check', render: () => <AttendanceScreen /> },
  { key: 'finals', title: 'Final Takvimi', icon: 'calendar-clock-outline', iconActive: 'calendar-clock', render: () => <FinalsScreen /> },
  { key: 'gpa', title: 'GPA Simülatörü', icon: 'calculator-variant-outline', iconActive: 'calculator-variant', render: () => <GpaScreen /> },
  { key: 'graduation', title: 'Mezuniyet', icon: 'certificate-outline', iconActive: 'certificate', render: () => <GraduationScreen /> },
  { key: 'calendar', title: 'Akademik Takvim', icon: 'calendar-month-outline', iconActive: 'calendar-month', render: () => <CalendarScreen /> },
  { key: 'rooms', title: 'Boş Sınıflar', icon: 'door-open', render: () => <RoomsScreen /> },
  { key: 'prereq', title: 'Önşartlar', icon: 'sitemap-outline', iconActive: 'sitemap', render: () => <PrereqScreen /> },
  { key: 'food', title: 'Yemek', icon: 'silverware', iconActive: 'silverware-fork-knife', render: () => <FoodScreen /> },
  { key: 'notif', title: 'Bildirimler', icon: 'bell-outline', iconActive: 'bell', render: (c) => <NotificationsScreen onUnread={c.setUnread} /> },
  { key: 'kart', title: 'Kampüs Kart', icon: 'credit-card-outline', iconActive: 'credit-card', render: () => <KampusKartScreen /> },
  { key: 'yurt', title: 'Yurt', icon: 'bed-outline', iconActive: 'bed', render: () => <YurtScreen /> },
  { key: 'ring', title: 'Ring', icon: 'bus', iconActive: 'bus-side', render: () => <ShuttleScreen /> },
  { key: 'map', title: 'Harita', icon: 'map-outline', iconActive: 'map', render: () => <MapScreen /> },
  { key: 'directory', title: 'Rehber', icon: 'account-search-outline', iconActive: 'account-search', render: () => <DirectoryScreen /> },
  { key: 'pharmacy', title: 'Eczane', icon: 'medical-bag', render: () => <PharmacyScreen /> },
  { key: 'radio', title: 'Radyo', icon: 'radio', render: () => <RadioScreen /> },
  { key: 'help', title: 'Yardım', icon: 'help-circle-outline', iconActive: 'help-circle', render: () => <HelpScreen /> },
  { key: 'emergency', title: 'Acil Durum', icon: 'alarm-light-outline', iconActive: 'alarm-light', render: () => <EmergencyScreen /> },
  { key: 'links', title: 'Bağlantılar', icon: 'link-variant', render: () => <LinksScreen /> },
  { key: 'profile', title: 'Profil', icon: 'account-circle-outline', iconActive: 'account-circle', render: (c) => <ProfileScreen session={c.session} /> },
  { key: 'settings', title: 'Ayarlar', icon: 'cog-outline', iconActive: 'cog', render: (c) => <SettingsScreen onSignOut={c.onSignOut} /> },
];

export const byKey = Object.fromEntries(MODULES.map((m) => [m.key, m]));

// ─── MainTabs ────────────────────────────────────────────────────────────────────────────────────────────
const BAR_H = 80; // Paper's MD3 bar height without labels
const BAR_GAP = 12;

// Shell: swipe-in side drawer with every module + user-chosen bottom bar.
export function MainTabs({ session, onSignOut }: { session: LoginSession; onSignOut: () => void }) {
  const { settings } = useSettings();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(settings.tabs[0] ?? 'home');
  const [unread, setUnread] = useState(0);
  const [gno, setGno] = useState<number | null>(null);
  // Start the slow loads now so the tabs open with data; the notification call also feeds the unread dot.
  useEffect(() => {
    prefetch('notif', () => ituLive.getNotifications()).then((r) => setUnread(r.CountUnread ?? 0), () => {});
    prefetch('ninova', () => ituLive.getNinovaFeed()).catch(() => {});
    prefetch('kepler', fetchKepler).then((r) => setGno(r.st?.genelNotOrtalamasi ?? null), () => {});
    pruneCache().catch(() => {});
  }, []);
  // Register the background check once per start (also records what's already there, so nothing old fires).
  useEffect(() => { setNotifications(settings.notify).catch(() => {}); }, []);
  const [update, setUpdate] = useState<Release | null>(null);
  useEffect(() => { cleanupApks(); checkUpdate().then(setUpdate, () => {}); }, []);
  // An OTA downloaded in the background otherwise only applies on the next cold start; offer it now.
  const { isUpdatePending } = Updates.useUpdates();
  const [otaLater, setOtaLater] = useState(false);

  const tabs = settings.tabs.filter((k) => byKey[k]);
  const routes = useMemo(() => tabs.map((k) => ({
    key: k, title: byKey[k].title, focusedIcon: byKey[k].iconActive ?? byKey[k].icon, unfocusedIcon: byKey[k].icon,
    badge: k === 'notif' && unread > 0,
  })), [tabs.join(), unread]);
  const tabIndex = tabs.indexOf(current);
  const [lastTab, setLastTab] = useState(tabs[0]);
  const back = useRef(false); // direction of the next screen change, for the AOSP open/close shift
  const go = (k: string) => { back.current = false; if (tabs.includes(current)) setLastTab(current); setCurrent(k); setOpen(false); };
  const ctx: Ctx = { session, setUnread, onSignOut, go, gno, unread };
  // Android back: close the drawer, or leave a drawer-only module for the last bottom tab.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (open) { setOpen(false); return true; }
      if (tabIndex < 0) { back.current = true; setCurrent(tabs.includes(lastTab) ? lastTab : tabs[0]); return true; }
      return false;
    });
    return () => sub.remove();
  }, [open, tabIndex, lastTab, tabs.join()]);

  return (
    <DrawerCtx.Provider value={() => setOpen(true)}>
      <DrawerLayout open={open} onOpen={() => setOpen(true)} onClose={() => setOpen(false)} drawerPosition="right" swipeEdgeWidth={48}
        drawerStyle={{ backgroundColor: theme.colors.surface, width: 300 }}
        renderDrawerContent={() => (
          <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom }}>
            <Text variant="titleMedium" style={mainTabsStyles.name}>{session.FirstName} {session.LastName}</Text>
            <Text variant="bodySmall" style={mainTabsStyles.unit}>{session.ITUNumber}</Text>
            <Drawer.Section showDivider={false}>
              {MODULES.map((m) => (
                <Drawer.Item key={m.key} label={m.title} icon={current === m.key ? m.iconActive ?? m.icon : m.icon}
                  active={current === m.key} onPress={() => go(m.key)}
                  right={m.key === 'notif' && unread ? () => <Text>{unread}</Text> : undefined} />
              ))}
            </Drawer.Section>
          </ScrollView>
        )}>
        {/* Bottom-bar switches animate inside BottomNavigation; leaving or entering the bar (drawer modules) re-keys this view. */}
        <Animated.View key={tabIndex >= 0 ? 'tabs' : current} entering={screenEnter(back.current)}
          style={[mainTabsStyles.flex, { backgroundColor: theme.colors.background }]}>
          {tabIndex >= 0 ? (
            <BottomNavigation navigationState={{ index: tabIndex, routes }} onIndexChange={(i) => setCurrent(tabs[i])}
              sceneAnimationEnabled sceneAnimationType="shifting" sceneAnimationEasing={EMPHASIZED_RN}
              // Expressive floating pill bar: inverse surface, icons only (labels stay as accessibility labels).
              labeled={false} safeAreaInsets={{ bottom: 0 }}
              // Absolute so screens scroll under it and only the pill itself is opaque; dark pill on light, raised surface on dark.
              barStyle={[mainTabsStyles.bar, { bottom: insets.bottom + BAR_GAP, borderColor: theme.colors.outlineVariant, backgroundColor: theme.dark ? theme.colors.surfaceVariant : theme.colors.inverseSurface }]}
              activeColor={theme.dark ? theme.colors.onSecondaryContainer : theme.colors.onPrimaryContainer}
              inactiveColor={theme.dark ? theme.colors.onSurfaceVariant : theme.colors.inverseOnSurface}
              activeIndicatorStyle={{ backgroundColor: theme.dark ? theme.colors.secondaryContainer : theme.colors.inversePrimary }}
              renderScene={({ route }) => <BarInset.Provider value={BAR_H + BAR_GAP * 2 + insets.bottom}><ModuleIcon.Provider value={byKey[route.key].iconActive ?? byKey[route.key].icon}>{byKey[route.key].render(ctx)}</ModuleIcon.Provider></BarInset.Provider>} />
          ) : <ModuleIcon.Provider value={byKey[current].iconActive ?? byKey[current].icon}>{byKey[current].render(ctx)}</ModuleIcon.Provider>}
        </Animated.View>
      </DrawerLayout>
      <UpdateDialog release={update} onClose={() => setUpdate(null)} />
      <Snackbar visible={isUpdatePending && !otaLater} onDismiss={() => setOtaLater(true)} duration={Number.MAX_SAFE_INTEGER}
        wrapperStyle={{ bottom: BAR_H + BAR_GAP + insets.bottom }}
        action={{ label: 'Yeniden başlat', onPress: () => { Updates.reloadAsync().catch(() => {}); } }}>Yeni sürüm hazır</Snackbar>
    </DrawerCtx.Provider>
  );
}

const mainTabsStyles = StyleSheet.create({ flex: { flex: 1 }, // zIndex: Paper puts the focused scene at zIndex 1, which (Fabric stacking) covered the absolute bar and ate its taps.
  bar: { position: 'absolute', left: 16, right: 16, borderRadius: 40, overflow: 'hidden', zIndex: 2, elevation: 6, borderWidth: StyleSheet.hairlineWidth }, name: { paddingHorizontal: 28 }, unit: { paddingHorizontal: 28, paddingBottom: 12, opacity: 0.7 } });

// ─── App ─────────────────────────────────────────────────────────────────────────────────────────────────
export function App() {
  const system = useColorScheme();
  const [session, setSession] = useState<LoginSession | null | undefined>(undefined); // undefined = restoring
  // Material You: the phone's wallpaper palette on Android 12+, else a palette generated from ITU blue.
  const { theme: m3 } = useMaterial3Theme({ fallbackSourceColor: ITU_SEED });

  useEffect(() => { restore().then(setSession, () => setSession(null)); }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <SettingsProvider>{(settings) => {
        const dark = settings.theme === 'system' ? system === 'dark' : settings.theme === 'dark';
        // Dynamic color on → device/Material You palette; off → fixed ITU theme. Keep Paper's extra keys (elevation…).
        const theme = settings.dynamicColor
          ? (dark ? { ...MD3DarkTheme, colors: { ...MD3DarkTheme.colors, ...m3.dark } } : { ...MD3LightTheme, colors: { ...MD3LightTheme.colors, ...m3.light } })
          : (dark ? darkTheme : lightTheme);
        return (
      <PaperProvider theme={{ ...theme, roundness: 6 }}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        {session === undefined ? (
          <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator /></View>
        ) : (
          <Animated.View key={session ? 'main' : 'login'} entering={screenEnter(!session)} style={{ flex: 1 }}>
            {session ? <MainTabs session={session} onSignOut={() => signOut().then(() => setSession(null))} />
              : <LoginScreen onDone={setSession} />}
          </Animated.View>
        )}
      </PaperProvider>
        );
      }}</SettingsProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
