import { useEffect, useState, useCallback, useContext, type ReactNode } from 'react';
import { ScrollView, RefreshControl, View, StyleSheet, Pressable, type ViewStyle } from 'react-native';
import { Card, Text, Banner, IconButton, Icon, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ituLive, type LoginSession } from '../api/client';
import type { Odev } from '../api/ninova';
import OdevItem from '../components/OdevItem';
import KartCard from '../components/KartCard';
import { DrawerCtx } from '../components/Header';
import { parseDate } from '../util';
import { useRun } from '../components/useRun';

type Food = { Baslik: string; Tarih: string; Yemek: string[] };
type Props = { session: LoginSession; go: (k: string) => void; gno: number | null; unread: number };

const DAY = 86400000;
const left = (d: Date) => {
  const ms = d.getTime() - Date.now();
  if (ms < DAY) return { big: `${Math.max(1, Math.round(ms / 3600000))}`, unit: 'saat' };
  return { big: `${Math.round(ms / DAY)}`, unit: 'gün' };
};

// Bento home: big tonal tiles (Material 3 Expressive shapes) that open their module on tap.
export default function HomeScreen({ session, go, gno, unread }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const openDrawer = useContext(DrawerCtx);
  const [food, setFood] = useState<Food | null>(null);
  const [odevler, setOdevler] = useState<Odev[]>([]);
  const { run, snackbar } = useRun();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    // Independent calls: one failing section shouldn't blank the others.
    const [f, o] = await Promise.allSettled([ituLive.getFoodMenus(), ituLive.getUpcomingAssignments()]);
    if (f.status === 'fulfilled') setFood({ Baslik: f.value.Baslik, Tarih: f.value.Tarih, Yemek: f.value.Yemek ?? [] });
    if (o.status === 'fulfilled') setOdevler(o.value.OdevList ?? []);
    if ([f, o].every((r) => r.status === 'rejected')) setError('Bağlantı hatası');
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const next = odevler.map((o) => ({ o, d: parseDate(o.OdevTeslimBitis) })).filter((x) => x.d.getTime() > Date.now())
    .sort((a, b) => a.d.getTime() - b.d.getTime())[0];
  const today = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }).toLocaleUpperCase('tr');
  const c = t.colors;

  return (
    <View style={[styles.flex, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.body} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
        <View style={styles.head}>
          <View style={styles.flex}>
            <Text variant="labelLarge" style={{ color: c.primary, letterSpacing: 0.6 }}>{today}</Text>
            <Text style={[styles.hello, { color: c.onBackground }]} numberOfLines={2}>Merhaba,{'\n'}{session.FirstName}</Text>
          </View>
          <IconButton icon="menu" mode="contained-tonal" size={26} style={styles.menu} onPress={openDrawer} accessibilityLabel="Menü" />
        </View>

        {error && <Banner visible actions={[{ label: 'Tekrar dene', onPress: load }]}>{error}</Banner>}
        <KartCard />

        <View style={styles.row}>
          <Tile bg={c.tertiaryContainer} fg={c.onTertiaryContainer} style={styles.tall} onPress={() => go('ninova')} label="En yakın teslim">
            {next ? (
              <>
                <Text style={[styles.num, { color: c.onTertiaryContainer }]}>{left(next.d).big}<Text style={styles.unit}> {left(next.d).unit}</Text></Text>
                <Text variant="titleSmall" numberOfLines={1} style={{ color: c.onTertiaryContainer, marginTop: 'auto' }}>{next.o.DersKodu}</Text>
                <Text variant="bodySmall" numberOfLines={2} style={{ color: c.onTertiaryContainer }}>{next.o.OdevBaslik}</Text>
              </>
            ) : <Text variant="titleMedium" style={{ color: c.onTertiaryContainer, marginTop: 'auto' }}>{loading ? '…' : 'Teslim yok'}</Text>}
          </Tile>
          <View style={styles.col}>
            <Tile bg={c.secondaryContainer} fg={c.onSecondaryContainer} style={styles.blob} onPress={() => go('kepler')} label="GNO">
              <Text style={[styles.num, { color: c.onSecondaryContainer }]}>{gno == null ? '–' : gno.toFixed(2).replace('.', ',')}</Text>
            </Tile>
            <Tile bg={c.primaryContainer} fg={c.onPrimaryContainer} onPress={() => go('notif')} label="Bildirim">
              <Text style={[styles.num, { color: c.onPrimaryContainer }]}>{unread}</Text>
            </Tile>
          </View>
        </View>

        <Card mode="contained" style={[styles.card, { backgroundColor: c.surfaceVariant }]}>
          <Card.Content>
            <Text variant="titleLarge" style={styles.bold}>Yaklaşan ödevler</Text>
          </Card.Content>
          {odevler.length ? odevler.map((o) => <OdevItem key={o.OdevId} o={o} run={run} />)
            : <Text style={styles.pad}>{loading ? 'Yükleniyor…' : 'Yaklaşan ödev yok.'}</Text>}
        </Card>

        <Pressable onPress={() => go('food')} accessibilityRole="button" accessibilityLabel="Yemek menüsü"
          style={[styles.card, styles.food, { backgroundColor: c.secondaryContainer }]}>
          <Text variant="titleLarge" style={[styles.bold, { color: c.onSecondaryContainer }]}>{food?.Baslik ?? 'Günün menüsü'}</Text>
          <View style={styles.chips}>
            {food?.Yemek.length ? food.Yemek.map((y, i) => (
              <View key={i} style={[styles.chip, { backgroundColor: c.surface }]}><Text variant="labelLarge">{y}</Text></View>
            )) : <Text style={{ color: c.onSecondaryContainer }}>{loading ? 'Yükleniyor…' : 'Menü bulunamadı.'}</Text>}
          </View>
        </Pressable>
      </ScrollView>
      {snackbar}
    </View>
  );
}

function Tile({ bg, fg, label, style, onPress, children }: { bg: string; fg: string; label: string; style?: ViewStyle; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      android_ripple={{ foreground: true }} style={[styles.tile, { backgroundColor: bg }, style]}>
      <View style={styles.tileHead}><Text variant="labelLarge" style={{ color: fg }}>{label}</Text><Icon source="arrow-top-right" size={16} color={fg} /></View>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 16, gap: 10, paddingBottom: 24 },
  head: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 4, paddingTop: 8, paddingBottom: 6 },
  hello: { fontSize: 40, lineHeight: 44, fontWeight: '800', letterSpacing: -1, marginTop: 6 },
  menu: { borderRadius: 18, width: 52, height: 52, margin: 0 },
  row: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 10 },
  tile: { borderRadius: 28, padding: 18, overflow: 'hidden', flex: 1 },
  tall: { minHeight: 200 },
  blob: { borderTopLeftRadius: 60, borderTopRightRadius: 60 },
  tileHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  num: { fontSize: 34, fontWeight: '800', letterSpacing: -0.5, marginTop: 4 },
  unit: { fontSize: 18, fontWeight: '600' },
  card: { borderRadius: 28 },
  food: { padding: 20, gap: 12 },
  bold: { fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 },
  pad: { padding: 16 },
});
