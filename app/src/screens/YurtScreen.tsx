import { View, StyleSheet } from 'react-native';
import { Card, List, Text } from 'react-native-paper';
import { getYurt, type Table } from '../api/portal';
import Header from '../components/Header';
import { useLoad, LoadScroll } from '../components/useLoad';

// Columns that are just action links on the web page (no value to show here).
const SKIP = new Set(['Dekont Yükleme', 'Detay']);

function Section({ title, table }: { title: string; table: Table | null }) {
  if (!table?.rows.length) return null;
  const cols = table.headers.map((h, i) => [h, i] as const).filter(([h]) => !SKIP.has(h));
  return (
    <View>
      <List.Subheader>{title}</List.Subheader>
      {table.rows.map((row, ri) => (
        <Card key={ri} style={styles.card} mode="contained">
          <Card.Content>
            {cols.map(([h, i]) => row[i] ? (
              <Text key={h} variant="bodyMedium"><Text style={styles.label}>{h}: </Text>{row[i]}</Text>
            ) : null)}
          </Card.Content>
        </Card>
      ))}
    </View>
  );
}

export default function YurtScreen() {
  const y = useLoad(() => getYurt());
  const d = y.data;
  const empty = d && !d.borclar?.rows.length && !d.dekontlar?.rows.length && !d.izinler?.rows.length && !d.izinTalepleri?.rows.length;
  return (
    <View style={styles.flex}>
      <Header title="Yurt" />
      <LoadScroll state={y} empty={empty ? 'Yurt kaydı bulunamadı.' : false}>
        <Section title="Borç Bilgileri" table={d?.borclar ?? null} />
        <Section title="Onay Bekleyen Dekontlar" table={d?.dekontlar ?? null} />
        <Section title="İzinler" table={d?.izinler ?? null} />
        <Section title="İzin Talepleri" table={d?.izinTalepleri ?? null} />
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { marginHorizontal: 12, marginBottom: 8 },
  label: { opacity: 0.6 },
});
