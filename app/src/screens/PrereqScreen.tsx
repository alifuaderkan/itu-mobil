import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { List, Searchbar, Text } from 'react-native-paper';
import Header from '../components/Header';
import { prettyPrereq, searchCourses, type Course } from '../api/ituhelper';

// Course search over itu-helper's catalog; shows each course's prerequisite text.
export default function PrereqScreen() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Course[]>([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => { searchCourses(q).then((r) => { setRows(r); setErr(null); }, (e) => setErr(e?.message ?? 'Yüklenemedi')); }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <View style={styles.flex}>
      <Header title="Önşartlar" />
      <Searchbar placeholder="Ders kodu (ör. BLG 223E)" value={q} onChangeText={setQ} style={styles.search} autoCapitalize="characters" />
      {err && <Text style={styles.pad}>{err}</Text>}
      {!rows.length && !err && <Text style={styles.pad}>{q.trim().length < 2 ? 'Bir ders kodu yaz.' : 'Ders bulunamadı.'}</Text>}
      <ScrollView style={styles.flex} keyboardShouldPersistTaps="handled">
        {rows.map((c) => (
          <List.Item key={c.code} title={`${c.code} · ${c.title}`} descriptionNumberOfLines={6}
            description={c.prereq === 'Yok' ? 'Önşart yok' : prettyPrereq(c.prereq)} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  search: { margin: 12 },
  pad: { padding: 16, textAlign: 'center', opacity: 0.7 },
});
