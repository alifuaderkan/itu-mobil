import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, List, Menu, Text } from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Header from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';
import { buildings, emptyRooms } from '../api/ituhelper';

const KEY = 'rooms:building';

// Rooms in a building that no lesson uses right now (itu-helper course schedule). Exams, events and labs aren't in it.
export default function RoomsScreen() {
  const [bld, setBld] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const list = useLoad(buildings);
  useEffect(() => { AsyncStorage.getItem(KEY).then((b) => setBld(b ?? 'EEB')); }, []);
  const state = useLoad(() => (bld ? emptyRooms(bld) : Promise.resolve([])), [bld]);
  const pick = (code: string) => { setBld(code); setOpen(false); AsyncStorage.setItem(KEY, code).catch(() => {}); };
  const name = list.data?.find((b) => b.code === bld)?.name ?? bld ?? '';
  const rows = state.data ?? [];
  return (
    <View style={styles.flex}>
      <Header title="Boş Sınıflar" />
      <Menu visible={open} onDismiss={() => setOpen(false)}
        anchor={<Button mode="outlined" icon="office-building" style={styles.pick} onPress={() => setOpen(true)} disabled={!list.data}>{name || 'Bina seç'}</Button>}>
        {(list.data ?? []).map((b) => <Menu.Item key={b.code} title={`${b.code} · ${b.name}`} onPress={() => pick(b.code)} />)}
      </Menu>
      <LoadScroll state={state} empty={!rows.length && 'Bu binada şu an boş derslik bulunamadı (ya da bugün ders yok).'}>
        {rows.map((r) => (
          <List.Item key={r.room} title={r.room} left={(p) => <List.Icon {...p} icon="door-open" />}
            description={r.freeUntil ? `${r.freeUntil}'e kadar boş` : 'Gün boyu boş'} />
        ))}
        {!!rows.length && <Text variant="bodySmall" style={styles.note}>Ders programına göre; sınav, etkinlik ve kapalı derslikler hesaba katılmaz.</Text>}
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pick: { margin: 12, alignSelf: 'flex-start' },
  note: { padding: 16, opacity: 0.6 },
});
