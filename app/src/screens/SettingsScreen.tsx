import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Checkbox, IconButton, List, SegmentedButtons, Switch, Text } from 'react-native-paper';
import Header, { BarSpace } from '../components/Header';
import { byKey, MODULES } from '../modules';
import { DEFAULTS, MAX_TABS, useSettings, type ThemePref } from '../settings';
import { setNotifications } from '../notify';
import { canUpdate, checkUpdate, currentBuild, type Release } from '../update';
import UpdateDialog from '../components/UpdateDialog';
import { useState } from 'react';
import { isDynamicThemeSupported } from '@pchmn/expo-material3-theme';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { EMPHASIZED } from '../components/Motion';

// Rows slide to their new place when the tab order or selection changes.
const slide = LinearTransition.duration(300).easing(EMPHASIZED);

export default function SettingsScreen({ onSignOut }: { onSignOut: () => void }) {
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
  return (
    <View style={styles.flex}>
      <Header title="Ayarlar" />
      <ScrollView>
        <List.Subheader>Tema</List.Subheader>
        <SegmentedButtons style={styles.pad} value={settings.theme} onValueChange={(v) => update({ theme: v as ThemePref })} buttons={[
          { value: 'system', label: 'Sistem', icon: 'theme-light-dark' },
          { value: 'light', label: 'Açık', icon: 'white-balance-sunny' },
          { value: 'dark', label: 'Koyu', icon: 'weather-night' }]} />
        <List.Item title="Dinamik renk" descriptionNumberOfLines={2}
          description={isDynamicThemeSupported ? 'Telefonunun duvar kağıdı renklerini kullan (Material You)' : 'Bu cihazda Material You yok; İTÜ mavisi tonları kullanılır'}
          left={(p) => <List.Icon {...p} icon="palette-outline" />}
          right={() => <Switch value={settings.dynamicColor} onValueChange={(v) => update({ dynamicColor: v })} />} />
        <List.Subheader>Bildirimler</List.Subheader>
        <List.Item title="Bildirim gönder" description="Yeni not, ödev, duyuru ve teslimden 1 gün önce hatırlatma (~30 dk'da bir kontrol)"
          descriptionNumberOfLines={3} left={(p) => <List.Icon {...p} icon="bell-ring-outline" />}
          right={() => <Switch value={settings.notify} onValueChange={async (v) => update({ notify: await setNotifications(v) })} />} />
        <List.Subheader>Alt menü sırası</List.Subheader>
        {tabs.filter((k) => byKey[k]).map((k, i) => (
          <Animated.View key={k} layout={slide} entering={FadeIn} exiting={FadeOut}>
            <List.Item title={`${i + 1}. ${byKey[k].title}`} left={(p) => <List.Icon {...p} icon={byKey[k].icon} />}
              right={() => (
                <View style={styles.arrows}>
                  <IconButton icon="arrow-up" disabled={i === 0} onPress={() => move(i, -1)} accessibilityLabel={`${byKey[k].title} yukarı`} />
                  <IconButton icon="arrow-down" disabled={i === tabs.length - 1} onPress={() => move(i, 1)} accessibilityLabel={`${byKey[k].title} aşağı`} />
                </View>
              )} />
          </Animated.View>
        ))}
        <List.Subheader>Alt menüde gösterilenler ({tabs.length}/{MAX_TABS})</List.Subheader>
        <Text style={styles.hint}>2 ile {MAX_TABS} arası modül seç. Hepsi yan menüde her zaman var.</Text>
        {/* Picked ones first, in bar order; the rest keep the drawer order. */}
        {[...tabs.filter((k) => byKey[k]).map((k) => byKey[k]), ...MODULES.filter((m) => !tabs.includes(m.key))]
          .filter((m) => m.key !== 'settings').map((m) => {
          const on = tabs.includes(m.key);
          return (
            <Animated.View key={m.key} layout={slide}>
              <List.Item title={m.title} left={(p) => <List.Icon {...p} icon={m.icon} />}
                disabled={!on && tabs.length >= MAX_TABS} onPress={() => toggle(m.key)}
                right={() => <Checkbox status={on ? 'checked' : 'unchecked'} disabled={!on && tabs.length >= MAX_TABS} onPress={() => toggle(m.key)} />} />
            </Animated.View>
          );
        })}
        <Button style={styles.pad} onPress={() => update({ tabs: DEFAULTS.tabs })}>Varsayılana dön</Button>
        <List.Subheader>Uygulama</List.Subheader>
        <List.Item title="Güncellemeleri denetle" description={canUpdate() ? `Sürüm: build ${currentBuild()}${upd ? ` · ${upd}` : ''}` : 'Expo Go içinde güncelleme yok'}
          left={(p) => <List.Icon {...p} icon="update" />} onPress={canUpdate() ? check : undefined} />
        <UpdateDialog release={release} onClose={() => setRelease(null)} />
        <Button style={styles.pad} mode="outlined" icon="logout" onPress={onSignOut}>Çıkış yap</Button>
        <BarSpace />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, pad: { marginHorizontal: 16, marginVertical: 8 }, hint: { paddingHorizontal: 16, opacity: 0.7 }, arrows: { flexDirection: 'row' } });
