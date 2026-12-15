import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { Banner, List, Searchbar, Text } from 'react-native-paper';
import { ituLive } from '../api/client';
import Header, { BarSpace, ListGroup } from '../components/Header';

// shortcut: PersonList item fields are guessed from the official bundle (FullName, Email, PrimaryIdentityTypeName); probe to pin them.
export default function DirectoryScreen() {
  const [q, setQ] = useState('');
  const [people, setPeople] = useState<Record<string, any>[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const search = async () => {
    if (q.trim().length < 3) return;
    setError(null); setPeople(null);
    try { setPeople((await ituLive.searchPerson(q.trim())).PersonList ?? []); } catch (e: any) { setError(e?.message ?? 'Arama başarısız'); setPeople([]); }
  };
  return (
    <View style={styles.flex}>
      <Header title="Rehber" />
      <Searchbar style={styles.search} placeholder="Ad soyad (en az 3 harf)" value={q} onChangeText={setQ} onSubmitEditing={search} />
      <ScrollView>
        {error && <Banner visible>{error}</Banner>}
        {!!people?.length && <ListGroup>
        {people.map((p, i) => (
          <List.Item key={i} title={p.FullName ?? `${p.Name ?? ''} ${p.Surname ?? ''}`}
            description={[p.PrimaryIdentityTypeName, p.UnitName ?? p.Unit, p.Email].filter(Boolean).join(' · ')} descriptionNumberOfLines={3}
            left={(x) => <List.Icon {...x} icon="account-outline" />}
            onPress={() => p.Email && Linking.openURL(`mailto:${p.Email}`)} />
        ))}
        </ListGroup>}
        {people && !people.length && !error && <Text style={styles.pad}>Kimse bulunamadı.</Text>}
        <BarSpace />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, search: { margin: 12 }, pad: { padding: 24, textAlign: 'center', opacity: 0.7 } });
