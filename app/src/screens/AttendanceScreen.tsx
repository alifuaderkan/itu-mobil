import { StyleSheet, View } from 'react-native';
import { Card, Text } from 'react-native-paper';
import Header from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';
import { Hero, Meter, Pill, useTone, type Tone } from '../components/Tone';
import { kepler } from '../api/kepler';
import { attendance, MIN_RATE, type Att } from '../attendance';

const toneOf = (a: Att | null): Tone => (!a ? 'muted' : a.left < 0 ? 'bad' : a.left <= 2 ? 'warn' : 'ok');
const pct = (n: number) => `%${Math.round(n)}`;

// This term's classes: attendance rate so far, hours missed, and how many more the %70 rule allows.
export default function AttendanceScreen() {
  const state = useLoad(async () => {
    const ds = [...await kepler.donemler()].sort((a, b) => b.akademikDonemId - a.akademikDonemId);
    const sc = await kepler.siniflar(ds[0].akademikDonemId);
    const rows = await Promise.all(sc.map(async (s) => {
      const y = await kepler.yoklama(s.sinifId).catch(() => null);
      return { s, a: attendance(y?.genelKatilim, y?.katilim) };
    }));
    // Most at risk first; courses without data last.
    return rows.sort((x, y) => (x.a?.left ?? 1e9) - (y.a?.left ?? 1e9));
  });
  const tone = useTone();
  const rows = state.data ?? [];
  const known = rows.flatMap((r) => (r.a ? [r.a] : []));
  const held = known.reduce((n, a) => n + a.held, 0), attended = known.reduce((n, a) => n + a.attended, 0);
  const absent = known.reduce((n, a) => n + a.absent, 0);
  const worst = rows[0]?.a ? rows[0] : null;

  return (
    <View style={styles.flex}>
      <Header title="Devamsızlık" />
      <LoadScroll state={state} empty={!rows.length && 'Bu dönem kayıtlı ders yok.'}>
        {!!known.length && (
          <View style={styles.body}>
            <Hero icon="account-check-outline" title="Bu dönem katılım" value={held ? pct((attended / held) * 100) : '–'}
              side={{ label: 'Devamsızlık', value: `${absent} saat` }}>
              {worst?.a && (
                <Text variant="bodyMedium" style={styles.heroNote}>
                  {worst.a.left < 0 ? `${worst.s.bransKodu} ${worst.s.dersKodu} sınırı aştı.`
                    : worst.a.left <= 2 ? `En az hak: ${worst.s.bransKodu} ${worst.s.dersKodu} · ${worst.a.left} saat kaldı`
                    : 'Bütün derslerde sınırın rahatça üstündesin.'}
                </Text>
              )}
            </Hero>
            {rows.map(({ s, a }) => {
              const t = toneOf(a);
              return (
                <Card key={s.sinifId} mode="elevated">
                  <Card.Content style={styles.card}>
                    <View style={styles.row}>
                      <View style={styles.flex}>
                        <Text variant="titleMedium">{s.bransKodu} {s.dersKodu}</Text>
                        <Text variant="bodyMedium" style={styles.muted} numberOfLines={1}>{s.dersAdiTR}</Text>
                      </View>
                      <Pill tone={t}>{a ? pct(a.rate) : '–'}</Pill>
                    </View>
                    {a ? (
                      <>
                        <Meter value={a.rate / 100} tone={t} marker={MIN_RATE / 100} />
                        <View style={styles.row}>
                          <Text variant="bodySmall" style={styles.muted}>{a.attended}/{a.held} saat katıldın · dönem {a.total} saat</Text>
                          <Text variant="labelMedium" style={{ color: tone(t) }}>
                            {a.left < 0 ? `${-a.left} saat aşıldı` : a.left === 0 ? 'Hak kalmadı' : `${a.left} saat hakkın var`}
                          </Text>
                        </View>
                      </>
                    ) : <Text variant="bodySmall" style={styles.muted}>Henüz yoklama girilmemiş.</Text>}
                  </Card.Content>
                </Card>
              );
            })}
            <Text variant="bodySmall" style={styles.note}>Hak, dönem saatlerinin %{100 - MIN_RATE}'ine göre hesaplanır; bazı derslerde sınır daha sıkı olabilir.</Text>
          </View>
        )}
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 12, gap: 12 },
  card: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  muted: { opacity: 0.7 },
  heroNote: { opacity: 0.85 },
  note: { opacity: 0.6, paddingHorizontal: 4 },
});
