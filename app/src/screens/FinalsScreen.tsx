import { StyleSheet, View } from 'react-native';
import { Card, Icon, Text } from 'react-native-paper';
import Header from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';
import { kepler, type Final } from '../api/kepler';

const fmtDate = (d: Date) => d.toLocaleDateString('tr-TR', { day: '2-digit', month: 'long', weekday: 'short' });
const fmtTime = (d: Date) => d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

// Upcoming finals of the current term, soonest first. Past exams dropped.
export default function FinalsScreen() {
  const state = useLoad(async () => {
    const ds = [...await kepler.donemler()].sort((a, b) => b.akademikDonemId - a.akademikDonemId);
    const list = await kepler.finalTakvimi(ds[0].akademikDonemId);
    const now = Date.now();
    return list.map((f) => ({ f, start: new Date(f.baslangicTarihi), end: new Date(f.bitisTarihi) }))
      .filter((x) => x.end.getTime() >= now).sort((a, b) => a.start.getTime() - b.start.getTime());
  });
  const rows = state.data ?? [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return (
    <View style={styles.flex}>
      <Header title="Final Takvimi" />
      <LoadScroll state={state} empty={!rows.length && 'Yaklaşan final sınavı yok.'}>
        {rows.map(({ f, start }: { f: Final; start: Date }) => {
          const days = Math.round((new Date(start).setHours(0, 0, 0, 0) - today.getTime()) / 86400000);
          return (
            <Card key={`${f.dersKodu}-${start.getTime()}`} style={styles.card} mode="contained">
              <Card.Content style={styles.row}>
                <View style={styles.flex}>
                  <Text variant="titleMedium">{f.dersKodu} · {f.dersAdiTR}</Text>
                  <View style={styles.line}><Icon source="calendar" size={15} /><Text variant="bodyMedium">{fmtDate(start)} · {fmtTime(start)}</Text></View>
                  <View style={styles.line}><Icon source="map-marker-outline" size={15} /><Text variant="bodyMedium">{f.finalMekanList?.map((m) => m.derslikKodu).join(', ') || 'Belli değil'}</Text></View>
                </View>
                <Text variant="labelLarge" style={styles.days}>{days <= 0 ? 'bugün' : `${days} gün`}</Text>
              </Card.Content>
            </Card>
          );
        })}
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { marginHorizontal: 12, marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  days: { opacity: 0.7 },
});
