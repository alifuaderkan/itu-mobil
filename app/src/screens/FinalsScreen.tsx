import { StyleSheet, View } from 'react-native';
import { Card, Icon, Text, useTheme } from 'react-native-paper';
import Header from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';
import { Hero, Pill, type Tone } from '../components/Tone';
import { kepler, type Final } from '../api/kepler';

type Exam = { f: Final; start: Date; days: number };
const time = (d: Date) => d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
const room = (f: Final) => f.finalMekanList?.map((m) => m.derslikKodu).filter(Boolean).join(', ') || 'Derslik belli değil';
const daysLabel = (n: number) => (n <= 0 ? 'Bugün' : n === 1 ? 'Yarın' : `${n} gün`);
const toneOf = (n: number): Tone => (n <= 1 ? 'bad' : n <= 3 ? 'warn' : 'info');

// Upcoming finals of the current term (Kepler dates are local time, no offset), soonest first.
export default function FinalsScreen() {
  const state = useLoad(async (): Promise<Exam[]> => {
    const ds = [...await kepler.donemler()].sort((a, b) => b.akademikDonemId - a.akademikDonemId);
    const list = await kepler.finalTakvimi(ds[0].akademikDonemId);
    const now = Date.now(), today = new Date().setHours(0, 0, 0, 0);
    return list.filter((f) => new Date(f.bitisTarihi).getTime() >= now)
      .map((f) => { const start = new Date(f.baslangicTarihi); return { f, start, days: Math.round((new Date(start).setHours(0, 0, 0, 0) - today) / 86400000) }; })
      .sort((a, b) => a.start.getTime() - b.start.getTime());
  });
  const t = useTheme();
  const rows = state.data ?? [];
  const [next, ...rest] = rows;

  return (
    <View style={styles.flex}>
      <Header title="Final Takvimi" subtitle={rows.length ? `${rows.length} sınav kaldı` : undefined} />
      <LoadScroll state={state} empty={!rows.length && 'Yaklaşan final sınavı yok.'}>
        {next && (
          <View style={styles.body}>
            <Hero icon="calendar-clock" title="Sıradaki final" value={next.days <= 1 ? daysLabel(next.days) : next.days}
              suffix={next.days > 1 ? 'gün' : undefined}
              side={{ label: next.start.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', weekday: 'short' }), value: time(next.start) }}>
              <Text variant="titleMedium" style={{ color: t.colors.onSecondaryContainer }}>{next.f.dersKodu} · {next.f.dersAdiTR}</Text>
              <View style={styles.line}>
                <Icon source="map-marker-outline" size={16} color={t.colors.onSecondaryContainer} />
                <Text variant="bodyMedium" style={{ color: t.colors.onSecondaryContainer }}>{room(next.f)}</Text>
              </View>
            </Hero>
            {rest.map(({ f, start, days }) => (
              <Card key={`${f.dersKodu}-${start.getTime()}`} mode="elevated">
                <Card.Content style={styles.row}>
                  <View style={[styles.date, { backgroundColor: t.colors.surfaceVariant }]}>
                    <Text variant="headlineSmall" style={styles.dateDay}>{start.getDate()}</Text>
                    <Text variant="labelSmall" style={styles.muted}>{start.toLocaleDateString('tr-TR', { month: 'short' }).toLocaleUpperCase('tr')}</Text>
                  </View>
                  <View style={styles.flex}>
                    <Text variant="titleMedium" numberOfLines={1}>{f.dersKodu}</Text>
                    <Text variant="bodyMedium" style={styles.muted} numberOfLines={1}>{f.dersAdiTR}</Text>
                    <View style={styles.line}>
                      <Icon source="clock-outline" size={14} /><Text variant="bodySmall">{time(start)}</Text>
                      <Icon source="map-marker-outline" size={14} /><Text variant="bodySmall" numberOfLines={1} style={styles.flex}>{room(f)}</Text>
                    </View>
                  </View>
                  <Pill tone={toneOf(days)}>{daysLabel(days)}</Pill>
                </Card.Content>
              </Card>
            ))}
          </View>
        )}
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 12, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  date: { width: 56, height: 60, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dateDay: { fontWeight: '700', lineHeight: 30 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  muted: { opacity: 0.7 },
});
