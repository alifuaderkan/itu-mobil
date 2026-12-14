import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Card, Chip, Icon, Searchbar, Text, useTheme } from 'react-native-paper';
import Header, { BarSpace } from '../components/Header';
import { prereqGroups, searchCourses, unlocks, type Course } from '../api/ituhelper';

type Hit = Course & { opens: string[] };

// Course search over itu-helper's catalog: prerequisites as AND-groups of alternative courses (tap a chip to look it
// up), plus which courses this one unlocks.
export default function PrereqScreen() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Hit[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const t = useTheme();
  useEffect(() => {
    let live = true;
    const h = setTimeout(async () => {
      try {
        const found = await searchCourses(q);
        const hits = await Promise.all(found.slice(0, 15).map(async (c) => ({ ...c, opens: await unlocks(c.code) })));
        if (live) { setRows(hits); setErr(null); }
      } catch (e: any) { if (live) setErr(e?.message ?? 'Yüklenemedi'); }
    }, 250);
    return () => { live = false; clearTimeout(h); };
  }, [q]);

  return (
    <View style={styles.flex}>
      <Header title="Önşartlar" />
      <Searchbar placeholder="Ders kodu (ör. BLG 223E)" value={q} onChangeText={setQ} style={styles.search} autoCapitalize="characters" autoCorrect={false} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        {err && <Text style={styles.pad}>{err}</Text>}
        {!rows.length && !err && (
          <View style={styles.empty}>
            <Icon source="sitemap-outline" size={40} color={t.colors.onSurfaceVariant} />
            <Text style={styles.pad}>{q.trim().length < 2 ? 'Bir ders kodu yaz; önşartlarını ve açtığı dersleri göster.' : 'Ders bulunamadı.'}</Text>
          </View>
        )}
        {rows.map((c) => {
          const groups = c.prereq === 'Yok' ? [] : prereqGroups(c.prereq);
          return (
            <Card key={c.code} mode="elevated">
              <Card.Title title={c.code} subtitle={c.title} subtitleNumberOfLines={2} titleVariant="titleLarge" />
              <Card.Content style={styles.card}>
                {c.prereq === 'Yok' ? (
                  <View style={styles.line}><Icon source="check-circle-outline" size={18} color={t.colors.primary} /><Text variant="bodyMedium">Önşartı yok</Text></View>
                ) : groups.length ? groups.map((g, i) => (
                  <View key={i} style={styles.group}>
                    <Text variant="labelMedium" style={styles.muted}>{i ? 've ' : ''}{g.length > 1 ? 'biri yeterli' : 'gerekli'}</Text>
                    <View style={styles.chips}>
                      {g.map((r) => (
                        <Chip key={r.code} compact icon="book-outline" onPress={() => setQ(r.code)}>{r.code}{r.min ? ` · ${r.min}` : ''}</Chip>
                      ))}
                    </View>
                  </View>
                )) : <Text variant="bodyMedium">{c.prereq}</Text>}
                {!!c.opens.length && (
                  <View style={styles.group}>
                    <Text variant="labelMedium" style={styles.muted}>Bu dersi verince açılanlar · {c.opens.length}</Text>
                    <View style={styles.chips}>
                      {c.opens.slice(0, 12).map((o) => <Chip key={o} compact mode="outlined" onPress={() => setQ(o)}>{o}</Chip>)}
                      {c.opens.length > 12 && <Chip compact mode="outlined" disabled>+{c.opens.length - 12}</Chip>}
                    </View>
                  </View>
                )}
              </Card.Content>
            </Card>
          );
        })}
        <BarSpace />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  search: { marginHorizontal: 12, marginTop: 12 },
  body: { padding: 12, gap: 12 },
  card: { gap: 12 },
  group: { gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  muted: { opacity: 0.7 },
  empty: { alignItems: 'center', paddingTop: 40, gap: 4 },
  pad: { padding: 16, textAlign: 'center', opacity: 0.7 },
});
