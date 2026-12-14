import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, IconButton, Menu, Text, TextInput, useTheme } from 'react-native-paper';
import Header from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';
import { fetchKepler } from './GradesScreen';
import { GRADES, simulate, type Planned } from '../gpa';

// Starts from the current GNO/credits (Kepler) and adds planned courses. Edits stay on screen only.
export default function GpaScreen() {
  const state = useLoad(fetchKepler);
  const theme = useTheme();
  const [rows, setRows] = useState<(Planned & { text: string })[]>([{ credit: 3, text: '3', grade: 'BB' }]);
  const [menu, setMenu] = useState<number | null>(null);
  const st = state.data?.st;
  const gno = st?.genelNotOrtalamasi ?? 0, cr = st?.alinanKredi ?? 0;
  const next = simulate(gno, cr, rows);
  const set = (i: number, p: Partial<Planned & { text: string }>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));

  return (
    <View style={styles.flex}>
      <Header title="GPA Simülatörü" />
      <LoadScroll state={state}>
        <Card style={styles.card} mode="contained"
          theme={{ colors: { surfaceVariant: theme.colors.secondaryContainer, onSurface: theme.colors.onSecondaryContainer } }}>
          <Card.Content style={styles.sum}>
            <View><Text variant="labelMedium">Şu anki GNO</Text><Text variant="headlineSmall">{gno.toFixed(2)}</Text></View>
            <View><Text variant="labelMedium">Kredi</Text><Text variant="headlineSmall">{cr}</Text></View>
            <View><Text variant="labelMedium">Yeni GNO</Text><Text variant="headlineSmall" style={{ color: theme.colors.primary }}>{next.toFixed(2)}</Text></View>
          </Card.Content>
        </Card>
        {rows.map((r, i) => (
          <View key={i} style={styles.row}>
            <TextInput mode="outlined" label="Kredi" keyboardType="decimal-pad" style={styles.credit} value={r.text}
              onChangeText={(t) => set(i, { text: t, credit: parseFloat(t.replace(',', '.')) || 0 })} />
            <Menu visible={menu === i} onDismiss={() => setMenu(null)}
              anchor={<Button mode="outlined" onPress={() => setMenu(i)} style={styles.grade}>{r.grade}</Button>}>
              {GRADES.map((g) => <Menu.Item key={g} title={g} onPress={() => { set(i, { grade: g }); setMenu(null); }} />)}
            </Menu>
            <IconButton icon="close" onPress={() => setRows((x) => x.filter((_, j) => j !== i))} accessibilityLabel="Satırı sil" />
          </View>
        ))}
        <Button icon="plus" style={styles.add} onPress={() => setRows((x) => [...x, { credit: 3, text: '3', grade: 'BB' }])}>Ders ekle</Button>
        <Text variant="bodySmall" style={styles.note}>Tekrar alınan dersin eski notu düşülmez; sonuç yaklaşıktır.</Text>
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { margin: 12 },
  sum: { flexDirection: 'row', justifyContent: 'space-around' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, marginTop: 6 },
  credit: { flex: 1 },
  grade: { minWidth: 90 },
  add: { margin: 12, alignSelf: 'flex-start' },
  note: { paddingHorizontal: 16, opacity: 0.6 },
});
