import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, IconButton, Text, TextInput, useTheme } from 'react-native-paper';
import Header from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';
import { Hero, useTone } from '../components/Tone';
import { fetchKepler } from './GradesScreen';
import { GRADES, GRADE_POINTS, simulate, type Planned } from '../gpa';

type Row = Planned & { text: string; name: string };
const blank = (i: number): Row => ({ credit: 3, text: '3', grade: 'BB', name: `Ders ${i}` });
const fmt = (x: number) => x.toFixed(2).replace('.', ',');

// Starts from the current GNO/credits (Kepler) and adds planned courses. Edits stay on screen only.
export default function GpaScreen() {
  const state = useLoad(fetchKepler);
  const t = useTheme();
  const tone = useTone();
  const [rows, setRows] = useState<Row[]>([blank(1)]);
  const st = state.data?.st;
  const gno = st?.genelNotOrtalamasi ?? 0, cr = st?.alinanKredi ?? 0;
  const next = simulate(gno, cr, rows);
  const delta = next - gno;
  const added = rows.reduce((n, r) => n + (r.credit > 0 && r.grade in GRADE_POINTS ? r.credit : 0), 0);
  const set = (i: number, p: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));

  return (
    <View style={styles.flex}>
      <Header title="GPA Simülatörü" />
      <LoadScroll state={state}>
        <View style={styles.body}>
          <Hero icon="calculator-variant-outline" title="Tahmini GNO" value={fmt(next)} suffix="/ 4,00"
            side={{ label: 'Şu an', value: fmt(gno) }}>
            <Text variant="titleSmall" style={{ color: Math.abs(delta) < 0.005 ? t.colors.onSecondaryContainer : tone(delta > 0 ? 'ok' : 'bad') }}>
              {Math.abs(delta) < 0.005 ? 'Değişmiyor' : `${delta > 0 ? '▲ +' : '▼ '}${fmt(delta)}`}
              <Text variant="bodyMedium" style={{ color: t.colors.onSecondaryContainer, opacity: 0.8 }}>  ·  {cr} + {added} kredi</Text>
            </Text>
          </Hero>
          {rows.map((r, i) => (
            <Card key={i} mode="elevated">
              <Card.Content style={styles.card}>
                <View style={styles.row}>
                  <TextInput mode="outlined" dense label="Ders" value={r.name} onChangeText={(v) => set(i, { name: v })} style={styles.flex} />
                  <TextInput mode="outlined" dense label="Kredi" keyboardType="decimal-pad" value={r.text} style={styles.credit}
                    onChangeText={(v) => set(i, { text: v, credit: parseFloat(v.replace(',', '.')) || 0 })} />
                  <IconButton icon="close" onPress={() => setRows((x) => x.filter((_, j) => j !== i))} accessibilityLabel="Dersi sil" />
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                  {GRADES.map((g) => (
                    <Chip key={g} compact selected={r.grade === g} showSelectedOverlay mode={r.grade === g ? 'flat' : 'outlined'}
                      onPress={() => set(i, { grade: g })}>{g}</Chip>
                  ))}
                </ScrollView>
              </Card.Content>
            </Card>
          ))}
          <Button icon="plus" mode="contained-tonal" style={styles.add} onPress={() => setRows((x) => [...x, blank(x.length + 1)])}>Ders ekle</Button>
          <Text variant="bodySmall" style={styles.note}>Tekrar alınan dersin eski notu düşülmez; sonuç yaklaşıktır.</Text>
        </View>
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 12, gap: 12 },
  card: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  credit: { width: 84 },
  chips: { gap: 6, paddingVertical: 2 },
  add: { alignSelf: 'flex-start' },
  note: { opacity: 0.6, paddingHorizontal: 4 },
});
