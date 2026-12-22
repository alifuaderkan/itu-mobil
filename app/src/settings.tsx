import * as Updates from 'expo-updates';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import * as Application from 'expo-application';
import * as IntentLauncher from 'expo-intent-launcher';
import { File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';
import * as Network from 'expo-network';
import { Alert, Animated as RNAnimated, Easing as RNEasing, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Checkbox, Dialog, Icon, IconButton, List, Portal, SegmentedButtons, Switch, Text, useTheme } from 'react-native-paper';
import { BarSpace, haptic, Header, humanError, ListGroup, hueOf, setHaptics } from './ui';
import { byKey, MODULES } from './app';
import { setNotifications } from './notifications';
import { isDynamicThemeSupported } from '@pchmn/expo-material3-theme';

// ─── screen rate meter ─────────────────────────────────────────────────────────────────────────────────
// Frames per second the display actually hands the app (requestAnimationFrame follows the vsync), measured while a native
// animation runs, like the sheet does. Independent of screen recorders, which can change the rate themselves.
function RateMeter() {
  const [fps, setFps] = useState(0);
  const spin = useRef(new RNAnimated.Value(0)).current;
  useEffect(() => {
    const loop = RNAnimated.loop(RNAnimated.timing(spin, { toValue: 1, duration: 1200, easing: RNEasing.linear, useNativeDriver: true }));
    loop.start();
    let n = 0, t0 = performance.now(), raf = 0, alive = true;
    const tick = () => {
      if (!alive) return;
      n++;
      const t = performance.now();
      if (t - t0 >= 1000) { setFps(Math.round((n * 1000) / (t - t0))); n = 0; t0 = t; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { alive = false; cancelAnimationFrame(raf); loop.stop(); };
  }, [spin]);
  return (
    <List.Item title="Ekran hızı testi" description={fps ? `${fps} kare/sn ölçüldü` : 'ölçülüyor…'}
      left={(p) => <List.Icon {...p} icon="speedometer" />}
      right={() => <RNAnimated.View style={{ transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}><Icon source="loading" size={24} /></RNAnimated.View>} />
  );
}

// ─── settings ────────────────────────────────────────────────────────────────────────────────────────────
// User prefs (bottom-bar modules, theme), persisted in AsyncStorage.

export type Palette = 'dynamic' | 'itu' | 'custom';
export type ThemePref = 'system' | 'light' | 'dark';
// Home screen blocks the user can show, hide and reorder (Ayarlar › Ana ekran düzeni).
export const HOME_BLOCKS: [key: string, title: string, icon: string][] = [
  ['kart', 'Kampüs Kart bakiyesi', 'credit-card-outline'], ['teslim', 'En yakın teslim', 'clipboard-clock-outline'],
  ['gno', 'GNO', 'school-outline'], ['bildirim', 'Bildirim sayısı', 'bell-outline'],
  ['yemek', 'Yemek menüsü', 'silverware-fork-knife'], ['hizmetler', 'Tüm hizmetler butonu', 'view-grid-outline'],
  ['odevler', 'Yaklaşan ödevler listesi', 'clipboard-list-outline'], ['kisayol', 'Kısayollar', 'star-outline'],
  ['ders', 'Bugünün dersleri', 'school-outline'], ['duyuru', 'Son duyurular', 'bullhorn-outline'], ['yurt', 'Yurt özeti', 'bed-outline'], ['takvim', 'Akademik takvim: sıradaki tarih', 'calendar-star'],
  ['ring', 'Ring: sıradaki sefer', 'bus'], ['sinav', 'Sıradaki final', 'calendar-clock-outline'], ['devam', 'Devamsızlık özeti', 'account-check-outline'],
];
export type Settings = { tabs: string[]; theme: ThemePref; notify: boolean; palette: Palette; haptics: boolean; kitty: boolean; home: string[]; shortcuts: string[] };
export const MAX_SHORTCUTS = 8;
export const DEFAULTS: Settings = { tabs: ['home', 'ninova', 'kepler', 'food', 'notif'], theme: 'system', notify: true, palette: 'dynamic', haptics: true, kitty: false, home: ['kart', 'teslim', 'yemek'], shortcuts: [] };
export const MAX_TABS = 5; // Material 3 bottom bar limit
const KEY = 'itu.settings';

const Ctx = createContext<{ settings: Settings; update: (p: Partial<Settings>) => void }>({ settings: DEFAULTS, update: () => {} });

export function SettingsProvider({ children }: { children: (s: Settings) => ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => { const o = v ? JSON.parse(v) : {}; setSettings({ ...DEFAULTS, ...(o.dynamicColor === false && !o.palette ? { palette: 'itu' as Palette } : {}), ...o }); }, () => setSettings(DEFAULTS));
  }, []);
  if (!settings) return null;
  setHaptics(settings.haptics);
  const update = (p: Partial<Settings>) => {
    const next = { ...settings, ...p };
    setSettings(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  };
  return <Ctx.Provider value={{ settings, update }}>{children(settings)}</Ctx.Provider>;
}

export const useSettings = () => useContext(Ctx);

// ─── update ──────────────────────────────────────────────────────────────────────────────────────────────
// In-app updates from GitHub Releases: CI publishes tag build-N with versionCode N (app.config.js), so a release is
// newer when N > our versionCode. The APK is downloaded to cache and handed to Android's package installer.

const REPO = 'alifuaderkan/itu-mobil';
export const APP_ID = 'dev.itumaterial.app';
export type Release = { build: number; notes: string; apk: string; page: string; size: number };

export const currentBuild = () => Number(Application.nativeBuildVersion) || 0;
// The running OTA, if any: short id + publish date, so "did the update arrive?" has an answer.
const otaLabel = () => (Updates.isEmbeddedLaunch || !Updates.updateId ? '' : ` · güncelleme ${Updates.updateId.slice(0, 8)}${Updates.createdAt ? ` (${Updates.createdAt.toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })})` : ''}`);
// JS-only update (OTA): download it and restart; say why when there is none, so a stuck device is diagnosable.
async function checkOta() {
  if (!Updates.isEnabled) return 'Güncelsin';
  const r = await Updates.checkForUpdateAsync();
  if (!r.isAvailable) return `Güncelsin${'reason' in r ? ` (${r.reason})` : ''}`;
  await Updates.fetchUpdateAsync();
  await Updates.reloadAsync();
  return 'Yeniden başlatılıyor…';
}

// Expo Go / dev builds report the host app's version; only the real APK can update itself.
export const canUpdate = () => Application.applicationId === APP_ID;

export async function latestRelease(): Promise<Release | null> {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`GitHub şu an yanıt vermiyor, biraz sonra dene (HTTP ${r.status})`); // e.g. 60 requests/hour per shared IP
  const j = await r.json();
  const asset = j.assets?.find((a: any) => a.name.endsWith('.apk'));
  const build = Number(/build-(\d+)/.exec(j.tag_name ?? '')?.[1]);
  return asset?.browser_download_url && build
    ? { build, notes: (j.body ?? '').trim(), apk: asset.browser_download_url, page: j.html_url, size: asset.size ?? 0 }
    : null;
}

export async function checkUpdate(): Promise<Release | null> {
  if (!canUpdate()) return null;
  const rel = await latestRelease();
  return rel && rel.build > currentBuild() ? rel : null;
}

export async function installUpdate(rel: Release) {
  const file = new File(Paths.cache, `itu-material-${rel.build}.apk`);
  // A download cut short leaves a truncated file; reuse it only when it has the published size.
  if (!file.exists || (rel.size && file.size !== rel.size)) await File.downloadFileAsync(rel.apk, file, { idempotent: true });
  const uri = await getContentUriAsync(file.uri);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: uri, type: 'application/vnd.android.package-archive', flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
  });
}

// ─── UpdateDialog ────────────────────────────────────────────────────────────────────────────────────────
// On mobile data, confirm before pulling the ~31 MB APK; on Wi-Fi just go. Unknown network → treat as Wi-Fi (don't block).
async function okToDownload(release: Release): Promise<boolean> {
  const net = await Network.getNetworkStateAsync().catch(() => null);
  if (!net || net.type === Network.NetworkStateType.WIFI) return true;
  const mb = release.size ? ` ~${Math.round(release.size / 1e6)} MB` : '';
  return new Promise((res) => Alert.alert('Mobil veri',
    `Wi-Fi'de değilsin. Güncelleme${mb} mobil verinden inecek. Devam edilsin mi?`,
    [{ text: 'Vazgeç', style: 'cancel', onPress: () => res(false) }, { text: 'Devam', onPress: () => res(true) }]));
}

// "Yeni sürüm var" dialog: release notes, then download + open the installer (browser as a fallback).
export function UpdateDialog({ release, onClose }: { release: Release | null; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    if (!release) return;
    if (!(await okToDownload(release))) return;
    setBusy(true); setError(null);
    try { await installUpdate(release); onClose(); }
    catch (e) { setError(humanError(e)); }
    setBusy(false);
  };
  return (
    <Portal>
      <Dialog visible={!!release} onDismiss={busy ? undefined : onClose}>
        <Dialog.Title>Yeni sürüm: build {release?.build}</Dialog.Title>
        <Dialog.ScrollArea style={{ maxHeight: 280 }}>
          <ScrollView><Text style={{ paddingVertical: 12 }}>{release?.notes || 'Yenilikler için sürüm sayfasına bak.'}</Text></ScrollView>
        </Dialog.ScrollArea>
        {!!error && <Dialog.Content><Text style={{ color: 'red' }}>{error}</Text></Dialog.Content>}
        <Dialog.Actions>
          {error ? <Button onPress={() => release && Linking.openURL(release.apk)}>Tarayıcıda indir</Button> : <Button disabled={busy} onPress={onClose}>Sonra</Button>}
          <Button mode="contained" loading={busy} disabled={busy} onPress={go}>{busy ? 'İndiriliyor…' : 'Güncelle'}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

// ─── SettingsScreen ──────────────────────────────────────────────────────────────────────────────────────
type Item = { key: string; title: string; icon: string; color?: string };

// One tidy list for "pick some, order them": chosen rows first (with ↑↓), the rest below. Shared by the bottom bar and
// the home blocks. `max` caps the chosen count, `min` keeps at least that many.
function OrderList({ items, on, onChange, max = Infinity, min = 0 }: { items: Item[]; on: string[]; onChange: (next: string[]) => void; max?: number; min?: number }) {
  const chosen = on.filter((k) => items.some((i) => i.key === k));
  const rows = [...chosen.map((k) => items.find((i) => i.key === k)!), ...items.filter((i) => !chosen.includes(i.key))];
  const flip = (k: string) => {
    if (chosen.includes(k)) { if (chosen.length > min) onChange(chosen.filter((x) => x !== k)); }
    else if (chosen.length < max) onChange([...chosen, k]);
  };
  const move = (i: number, d: -1 | 1) => { const n = [...chosen]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
  return (
    <ListGroup reorder>
      {rows.map((it) => {
        const i = chosen.indexOf(it.key), isOn = i >= 0, full = !isOn && chosen.length >= max;
        return (
          <List.Item key={it.key} title={it.title} disabled={full} onPress={() => flip(it.key)} style={full ? styles.dim : undefined}
            left={(p) => <List.Icon {...p} icon={it.icon} color={it.color} />}
            right={() => (
              <View style={styles.arrows}>
                {isOn && <IconButton icon="arrow-up" size={20} disabled={i === 0} onPress={() => move(i, -1)} accessibilityLabel={`${it.title} yukarı`} />}
                {isOn && <IconButton icon="arrow-down" size={20} disabled={i === chosen.length - 1} onPress={() => move(i, 1)} accessibilityLabel={`${it.title} aşağı`} />}
                <Checkbox status={isOn ? 'checked' : 'unchecked'} disabled={full} onPress={() => flip(it.key)} />
              </View>
            )} />
        );
      })}
    </ListGroup>
  );
}

// Section = title + one-line explanation + its content, so every block of the screen looks the same.
function Section({ title, hint, children, reset }: { title: string; hint?: string; children: ReactNode; reset?: () => void }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <View style={styles.flex}>
          <Text variant="titleMedium" style={styles.sectionTitle}>{title}</Text>
          {!!hint && <Text variant="bodySmall" style={styles.hint}>{hint}</Text>}
        </View>
        {reset && <Button compact onPress={reset}>Sıfırla</Button>}
      </View>
      {children}
    </View>
  );
}

export function SettingsScreen({ onSignOut }: { onSignOut: () => void }) {
  const theme = useTheme();
  const { settings, update } = useSettings();
  const { tabs } = settings;
  const [release, setRelease] = useState<Release | null>(null);
  const [upd, setUpd] = useState<string | null>(null);
  const check = async () => {
    setUpd('Denetleniyor…');
    try {
      const r = await checkUpdate(); setRelease(r);
      if (r) return setUpd(null);
      setUpd(await checkOta());
    } catch (e) { setUpd(`Denetlenemedi: ${e instanceof Error ? e.message : e}`); }
  };
  const shortcuts = settings.shortcuts.filter((k) => byKey[k]);
  const home = settings.home.filter((k) => HOME_BLOCKS.some((b) => b[0] === k));
  const mods = MODULES.filter((m) => m.key !== 'settings');
  return (
    <View style={styles.flex}>
      <Header title="Ayarlar" />
      <ScrollView>
        <Section title="Görünüm">
          <ListGroup>
            <SegmentedButtons key="theme" style={styles.seg} value={settings.theme} onValueChange={(v) => update({ theme: v as ThemePref })} buttons={[
              { value: 'system', label: 'Sistem', icon: 'theme-light-dark' },
              { value: 'light', label: 'Açık', icon: 'white-balance-sunny' },
              { value: 'dark', label: 'Koyu', icon: 'weather-night' }]} />
            <SegmentedButtons key="palette" style={styles.seg} value={settings.palette} onValueChange={(v) => update({ palette: v as Palette })} buttons={[
              { value: 'dynamic', label: isDynamicThemeSupported ? 'Material You' : 'Material', icon: 'palette-outline' },
              { value: 'itu', label: 'İTÜ', icon: 'school-outline' },
              { value: 'custom', label: 'Özel', icon: 'leaf' }]} />
            <List.Item key="kitty" title="Kedi modu" description="Kedi simgeleri ve zencefil renkleri (palet seçimini geçersiz kılar)" descriptionNumberOfLines={2}
              left={(p) => <List.Icon {...p} icon="cat" />}
              right={() => <Switch value={settings.kitty} onValueChange={(v) => { haptic.toggle(v); update({ kitty: v }); }} />} />
            <List.Item key="haptics" title="Dokunsal geri bildirim" description="Dokunuş, sekme, anahtar ve sonuçlarda hafif titreşim (cihazın dokunma geri bildirimi kapalıysa çalışmaz)"
              descriptionNumberOfLines={3} left={(p) => <List.Icon {...p} icon="vibrate" />}
              right={() => <Switch value={settings.haptics} onValueChange={(v) => { setHaptics(v); update({ haptics: v }); if (v) haptic.toggle(true); }} />} />
            <RateMeter />
          </ListGroup>
        </Section>

        <Section title="Bildirimler">
          <ListGroup>
            <List.Item key="notify" title="Bildirim gönder" description="Yeni not, ödev, duyuru ve teslimden 1 gün önce hatırlatma"
              descriptionNumberOfLines={3} left={(p) => <List.Icon {...p} icon="bell-ring-outline" />}
              right={() => <Switch value={settings.notify} onValueChange={async (v) => { haptic.toggle(v); update({ notify: await setNotifications(v) }); }} />} />
          </ListGroup>
        </Section>

        <Section title="Alt menü" hint={`${tabs.length}/${MAX_TABS} seçili · en az 2. Seçilmeyenler "Tüm hizmetler"de durur.`} reset={() => update({ tabs: DEFAULTS.tabs })}>
          <OrderList items={mods.map((m) => ({ key: m.key, title: m.title, icon: m.icon, color: hueOf(m.hue, theme).primary }))}
            on={tabs} onChange={(t) => update({ tabs: t })} max={MAX_TABS} min={2} />
        </Section>

        <Section title="Ana ekran" hint="Açık olanlar bu sırayla görünür." reset={() => update({ home: DEFAULTS.home, shortcuts: DEFAULTS.shortcuts })}>
          <OrderList items={HOME_BLOCKS.map(([key, title, icon]) => ({ key, title, icon }))} on={home} onChange={(h) => update({ home: h })} />
        </Section>

        {home.includes('kisayol') && (
          <Section title="Kısayollar" hint={`Kısayollar bloğundaki hizmetler (${shortcuts.length}/${MAX_SHORTCUTS}).`}>
            <OrderList items={MODULES.filter((m) => m.key !== 'home').map((m) => ({ key: m.key, title: m.title, icon: m.icon, color: hueOf(m.hue, theme).primary }))}
              on={shortcuts} onChange={(s) => update({ shortcuts: s })} max={MAX_SHORTCUTS} />
          </Section>
        )}

        <Section title="Uygulama">
          <ListGroup>
            <List.Item key="upd" title="Güncellemeleri denetle" descriptionNumberOfLines={2}
              description={canUpdate() ? `build ${currentBuild()}${otaLabel()}${upd ? ` · ${upd}` : ''}` : 'Expo Go içinde güncelleme yok'}
              left={(p) => <List.Icon {...p} icon="update" />} onPress={canUpdate() ? check : undefined} />
            <List.Item key="out" title="Çıkış yap" titleStyle={{ color: theme.colors.error }} left={(p) => <List.Icon {...p} icon="logout" color={theme.colors.error} />} onPress={onSignOut} />
          </ListGroup>
        </Section>
        <UpdateDialog release={release} onClose={() => setRelease(null)} />
        <BarSpace />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 }, seg: { margin: 12 }, arrows: { flexDirection: 'row', alignItems: 'center' }, dim: { opacity: 0.5 },
  section: { marginTop: 8 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', paddingLeft: 24, paddingRight: 8 },
  sectionTitle: { fontWeight: '600' },
  hint: { opacity: 0.7, paddingBottom: 4 },
});
