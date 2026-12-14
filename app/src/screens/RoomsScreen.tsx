import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Card, Dialog, List, Portal, Searchbar, Text, TouchableRipple, useTheme } from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Header from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';
import { Hero, useTone } from '../components/Tone';
import { buildings, emptyRooms } from '../api/ituhelper';

const KEY = 'rooms:building';
const now = () => new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

// Rooms in a building that no lesson uses right now (itu-helper course schedule). Exams, events and labs aren't in it.
export default function RoomsScreen() {
  const [bld, setBld] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState('');
  const t = useTheme();
  const tone = useTone();
  const list = useLoad(buildings);
  useEffect(() => { AsyncStorage.getItem(KEY).then((b) => setBld(b ?? 'EEB')); }, []);
  const state = useLoad(() => (bld ? emptyRooms(bld) : Promise.resolve([])), [bld]);
  const pick = (code: string) => { setBld(code); setPicking(false); setQ(''); AsyncStorage.setItem(KEY, code).catch(() => {}); };
  const b = list.data?.find((x) => x.code === bld);
  const rows = state.data ?? [];
  const allDay = rows.filter((r) => !r.freeUntil).length;
  const ql = q.trim().toLocaleLowerCase('tr');
  const shown = (list.data ?? []).filter((x) => !ql || `${x.code} ${x.name}`.toLocaleLowerCase('tr').includes(ql));

  return (
    <View style={styles.flex}>
      <Header title="Boş Sınıflar" subtitle={`Saat ${now()}`} />
      <LoadScroll state={state}>
        <View style={styles.body}>
          <Card mode="elevated" onPress={() => setPicking(true)}>
            <Card.Title title={b?.name ?? bld ?? 'Bina seç'} subtitle={b ? `${b.code} · dokun ve değiştir` : 'Dokun ve bina seç'} titleNumberOfLines={2}
              left={(p) => <List.Icon {...p} icon="office-building-marker-outline" />} right={(p) => <List.Icon {...p} icon="chevron-down" style={styles.end} />} />
          </Card>
          {!state.loading && (
            <Hero icon="door-open" title="Şu an boş" value={rows.length} suffix="derslik"
              side={allDay && allDay < rows.length ? { label: 'Bugün dersi bitmiş', value: allDay } : undefined} />
          )}
          <View style={styles.grid}>
            {rows.map((r) => (
              <Card key={r.room} mode="elevated" style={styles.tile}>
                <Card.Content style={styles.tileBody}>
                  <Text variant="titleLarge" style={styles.room}>{r.room}</Text>
                  <Text variant="labelMedium" style={{ color: tone(r.freeUntil ? 'warn' : 'ok') }}>
                    {r.freeUntil ? `${r.freeUntil}'a kadar` : 'Bugün ders yok'}
                  </Text>
                </Card.Content>
              </Card>
            ))}
          </View>
          {!state.loading && !rows.length && <Text style={styles.pad}>Bu binada şu an boş derslik bulunamadı ya da bugün ders yok.</Text>}
          <Text variant="bodySmall" style={styles.note}>Ders programına göre hesaplanır; sınav, etkinlik ve kapalı derslikler bilinmez.</Text>
        </View>
      </LoadScroll>
      <Portal>
        <Dialog visible={picking} onDismiss={() => setPicking(false)} style={styles.dialog}>
          <Dialog.Title>Bina seç</Dialog.Title>
          <Dialog.Content><Searchbar placeholder="Ara (EEB, Elektrik…)" value={q} onChangeText={setQ} /></Dialog.Content>
          <Dialog.ScrollArea style={styles.area}>
            <ScrollView keyboardShouldPersistTaps="handled">
              {shown.map((x) => (
                <TouchableRipple key={x.code} onPress={() => pick(x.code)}>
                  <List.Item title={x.name} description={x.code} titleNumberOfLines={2}
                    titleStyle={x.code === bld ? { color: t.colors.primary, fontWeight: '700' } : undefined} />
                </TouchableRipple>
              ))}
            </ScrollView>
          </Dialog.ScrollArea>
        </Dialog>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 12, gap: 12 },
  end: { marginRight: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '31.5%' },
  tileBody: { paddingHorizontal: 12, gap: 2 },
  room: { fontWeight: '700' },
  pad: { padding: 16, textAlign: 'center', opacity: 0.7 },
  note: { opacity: 0.6, paddingHorizontal: 4 },
  dialog: { maxHeight: '85%' },
  area: { paddingHorizontal: 0, maxHeight: 420 },
});
