import { StyleSheet, View } from 'react-native';
import { List, Text, useTheme } from 'react-native-paper';
import Header from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';
import { kepler } from '../api/kepler';

// This term's classes with attendance %. Red <60, amber <70 (İTÜ devamsızlık sınırı bölüme göre değişir, kabaca %70).
const pct = (g: string | null) => { const n = parseFloat((g ?? '').replace('%', '')); return Number.isFinite(n) ? n : null; };

export default function AttendanceScreen() {
  const state = useLoad(async () => {
    const ds = [...await kepler.donemler()].sort((a, b) => b.akademikDonemId - a.akademikDonemId);
    const sc = await kepler.siniflar(ds[0].akademikDonemId);
    return Promise.all(sc.map(async (s) => ({ s, y: await kepler.yoklama(s.sinifId).catch(() => null) })));
  });
  const theme = useTheme();
  const rows = state.data ?? [];
  return (
    <View style={styles.flex}>
      <Header title="Devamsızlık" />
      <LoadScroll state={state} empty={!rows.length && 'Bu dönem kayıtlı ders yok.'}>
        {rows.map(({ s, y }) => {
          const p = pct(y?.genelKatilim ?? null);
          const color = p == null ? theme.colors.onSurfaceVariant : p < 60 ? theme.colors.error : p < 70 ? '#c77700' : theme.colors.primary;
          return (
            <List.Item key={s.sinifId} title={`${s.bransKodu} ${s.dersKodu}`} description={s.dersAdiTR}
              right={() => <View style={styles.right}>
                <Text variant="titleMedium" style={{ color }}>{p == null ? '–' : `%${p.toFixed(0)}`}</Text>
                {!!y?.katilim && <Text variant="bodySmall" style={styles.sub}>{y.katilim}</Text>}
              </View>} />
          );
        })}
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  right: { alignItems: 'flex-end', justifyContent: 'center' },
  sub: { opacity: 0.6 },
});
