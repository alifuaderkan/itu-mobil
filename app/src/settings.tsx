import * as Updates from 'expo-updates';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import * as Application from 'expo-application';
import * as IntentLauncher from 'expo-intent-launcher';
import { Directory, File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';
import * as Network from 'expo-network';
import { Alert, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Checkbox, Dialog, IconButton, List, Portal, SegmentedButtons, Switch, Text, useTheme } from 'react-native-paper';
import { BarSpace, Header, ListGroup, hueOf } from './ui';
import { byKey, MODULES } from './app';
import { setNotifications } from './notifications';
import { isDynamicThemeSupported } from '@pchmn/expo-material3-theme';

// ─── settings ────────────────────────────────────────────────────────────────────────────────────────────
// User prefs (bottom-bar modules, theme), persisted in AsyncStorage.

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
export type Settings = { tabs: string[]; theme: ThemePref; notify: boolean; dynamicColor: boolean; home: string[]; shortcuts: string[] };
export const MAX_SHORTCUTS = 8;
export const DEFAULTS: Settings = { tabs: ['home', 'ninova', 'kepler', 'food', 'notif'], theme: 'system', notify: true, dynamicColor: true, home: ['kart', 'teslim', 'yemek', 'hizmetler'], shortcuts: ['ninova', 'kepler', 'food', 'yurt'] };
export const MAX_TABS = 5; // Material 3 bottom bar limit
const KEY = 'itu.settings';

const Ctx = createContext<{ settings: Settings; update: (p: Partial<Settings>) => void }>({ settings: DEFAULTS, update: () => {} });

export function SettingsProvider({ children }: { children: (s: Settings) => ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => setSettings({ ...DEFAULTS, ...(v ? JSON.parse(v) : {}) }), () => setSettings(DEFAULTS));
  }, []);
  if (!settings) return null;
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
// Expo Go / dev builds report the host app's version; only the real APK can update itself.
export const canUpdate = () => Application.applicationId === APP_ID;

export async function latestRelease(): Promise<Release | null> {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) return null;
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
  if (!file.exists) await File.downloadFileAsync(rel.apk, file, { idempotent: true });
  const uri = await getContentUriAsync(file.uri);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: uri, type: 'application/vnd.android.package-archive', flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
  });
}

// Delete downloaded APKs already installed (build ≤ ours). We can't delete right after launching the installer (it's
// still reading the file, and install replaces our process), so we clean up on the next start, running the new build.
export function cleanupApks() {
  for (const f of new Directory(Paths.cache).list()) {
    const build = Number(/^itu-material-(\d+)\.apk$/.exec(f.name)?.[1]);
    if (build && build <= currentBuild()) try { f.delete(); } catch {}
  }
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
    catch (e: any) { setError(e?.message ?? 'İndirme başarısız'); }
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
export function SettingsScreen({ onSignOut }: { onSignOut: () => void }) {
  const theme = useTheme();
  const { settings, update } = useSettings();
  const { tabs } = settings;
  const [release, setRelease] = useState<Release | null>(null);
  const [upd, setUpd] = useState<string | null>(null);
  const check = async () => {
    setUpd('Denetleniyor…');
    try { const r = await checkUpdate(); setRelease(r); setUpd(r ? null : 'Güncelsin'); } catch { setUpd('Denetlenemedi'); }
  };
  const toggle = (key: string) => {
    if (tabs.includes(key)) { if (tabs.length > 2) update({ tabs: tabs.filter((k) => k !== key) }); }
    else if (tabs.length < MAX_TABS) update({ tabs: [...tabs, key] }); // new tab goes last; reorder below
  };
  const move = (i: number, d: -1 | 1) => {
    const next = [...tabs];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    update({ tabs: next });
  };
  const shortcuts = settings.shortcuts.filter((k) => byKey[k]);
  const home = settings.home.filter((k) => HOME_BLOCKS.some((b) => b[0] === k));
  const toggleHome = (key: string) => update({ home: home.includes(key) ? home.filter((k) => k !== key) : [...home, key] });
  const moveHome = (i: number, d: -1 | 1) => {
    const next = [...home];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    update({ home: next });
  };
  const homeRow = (key: string) => HOME_BLOCKS.find((b) => b[0] === key)!;
  return (
    <View style={styles.flex}>
      <Header title="Ayarlar" />
      <ScrollView>
        <ListGroup title="Görünüm">
          <SegmentedButtons key="theme" style={styles.seg} value={settings.theme} onValueChange={(v) => update({ theme: v as ThemePref })} buttons={[
            { value: 'system', label: 'Sistem', icon: 'theme-light-dark' },
            { value: 'light', label: 'Açık', icon: 'white-balance-sunny' },
            { value: 'dark', label: 'Koyu', icon: 'weather-night' }]} />
          <List.Item key="dyn" title="Dinamik renk" descriptionNumberOfLines={2}
            description={isDynamicThemeSupported ? 'Telefonunun duvar kağıdı renklerini kullan (Material You)' : 'Bu cihazda Material You yok; İTÜ mavisi tonları kullanılır'}
            left={(p) => <List.Icon {...p} icon="palette-outline" />}
            right={() => <Switch value={settings.dynamicColor} onValueChange={(v) => update({ dynamicColor: v })} />} />
        </ListGroup>
        <ListGroup title="Bildirimler">
          <List.Item key="notify" title="Bildirim gönder" description="Yeni not, ödev, duyuru ve teslimden 1 gün önce hatırlatma (~30 dk'da bir kontrol)"
            descriptionNumberOfLines={3} left={(p) => <List.Icon {...p} icon="bell-ring-outline" />}
            right={() => <Switch value={settings.notify} onValueChange={async (v) => update({ notify: await setNotifications(v) })} />} />
        </ListGroup>
        <ListGroup title="Alt menü sırası">
          {tabs.filter((k) => byKey[k]).map((k, i) => (
            <List.Item key={k} title={`${i + 1}. ${byKey[k].title}`} left={(p) => <List.Icon {...p} icon={byKey[k].icon} color={hueOf(byKey[k].hue, theme).primary} />}
              right={() => (
                <View style={styles.arrows}>
                  <IconButton icon="arrow-up" disabled={i === 0} onPress={() => move(i, -1)} accessibilityLabel={`${byKey[k].title} yukarı`} />
                  <IconButton icon="arrow-down" disabled={i === tabs.length - 1} onPress={() => move(i, 1)} accessibilityLabel={`${byKey[k].title} aşağı`} />
                </View>
              )} />
          ))}
        </ListGroup>
        <Text style={styles.hint}>Alt menüde {tabs.length}/{MAX_TABS} · 2 ile {MAX_TABS} arası modül seç. Hepsi yan menüde her zaman var.</Text>
        {/* Picked ones first, in bar order; the rest keep the drawer order. */}
        <ListGroup title="Alt menüde gösterilenler">
          {[...tabs.filter((k) => byKey[k]).map((k) => byKey[k]), ...MODULES.filter((m) => !tabs.includes(m.key))]
            .filter((m) => m.key !== 'settings').map((m) => {
            const on = tabs.includes(m.key);
            return (
              <List.Item key={m.key} title={m.title} left={(p) => <List.Icon {...p} icon={m.icon} />}
                disabled={!on && tabs.length >= MAX_TABS} onPress={() => toggle(m.key)}
                right={() => <Checkbox status={on ? 'checked' : 'unchecked'} disabled={!on && tabs.length >= MAX_TABS} onPress={() => toggle(m.key)} />} />
            );
          })}
        </ListGroup>
        <Button style={styles.pad} onPress={() => update({ tabs: DEFAULTS.tabs })}>Varsayılana dön</Button>
        <Text style={styles.hint}>Açık olanlar ana ekranda bu sırayla görünür; sırayı oklarla değiştir.</Text>
        <ListGroup title="Ana ekran düzeni">
          {[...home, ...HOME_BLOCKS.map((b) => b[0]).filter((k) => !home.includes(k))].map((k) => {
            const [, title, icon] = homeRow(k), on = home.includes(k), i = home.indexOf(k);
            return (
              <List.Item key={k} title={title} left={(p) => <List.Icon {...p} icon={icon} />} onPress={() => toggleHome(k)}
                right={() => (
                  <View style={styles.arrows}>
                    {on && <IconButton icon="arrow-up" disabled={i === 0} onPress={() => moveHome(i, -1)} accessibilityLabel={`${title} yukarı`} />}
                    {on && <IconButton icon="arrow-down" disabled={i === home.length - 1} onPress={() => moveHome(i, 1)} accessibilityLabel={`${title} aşağı`} />}
                    <Checkbox status={on ? 'checked' : 'unchecked'} onPress={() => toggleHome(k)} />
                  </View>
                )} />
            );
          })}
        </ListGroup>
        <Text style={styles.hint}>Kısayollar bloğunda görünecek hizmetler ({shortcuts.length}/{MAX_SHORTCUTS}). Blok kapalıysa ana ekranda görünmez.</Text>
        <ListGroup title="Kısayollar">
          {MODULES.filter((m) => m.key !== 'home').map((m) => {
            const on = shortcuts.includes(m.key);
            const flip = () => update({ shortcuts: on ? shortcuts.filter((k) => k !== m.key) : [...shortcuts, m.key] });
            return (
              <List.Item key={m.key} title={m.title} left={(p) => <List.Icon {...p} icon={m.icon} color={hueOf(m.hue, theme).primary} />}
                disabled={!on && shortcuts.length >= MAX_SHORTCUTS} onPress={flip}
                right={() => <Checkbox status={on ? 'checked' : 'unchecked'} disabled={!on && shortcuts.length >= MAX_SHORTCUTS} onPress={flip} />} />
            );
          })}
        </ListGroup>
        <Button style={styles.pad} onPress={() => update({ home: DEFAULTS.home, shortcuts: DEFAULTS.shortcuts })}>Ana ekranı varsayılana döndür</Button>
        <ListGroup title="Uygulama">
          <List.Item key="upd" title="Güncellemeleri denetle" description={canUpdate() ? `Sürüm: build ${currentBuild()}${otaLabel()}${upd ? ` · ${upd}` : ''}` : 'Expo Go içinde güncelleme yok'}
            left={(p) => <List.Icon {...p} icon="update" />} onPress={canUpdate() ? check : undefined} />
        </ListGroup>
        <UpdateDialog release={release} onClose={() => setRelease(null)} />
        <Button style={styles.pad} mode="outlined" icon="logout" onPress={onSignOut}>Çıkış yap</Button>
        <BarSpace />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, pad: { marginHorizontal: 16, marginVertical: 8 }, hint: { paddingHorizontal: 24, opacity: 0.7 }, seg: { margin: 12 }, arrows: { flexDirection: 'row' } });
