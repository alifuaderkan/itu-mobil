import { useEffect, useState, useCallback } from 'react';
import { ScrollView, RefreshControl, View, StyleSheet } from 'react-native';
import { Card, List, Text, Banner } from 'react-native-paper';
import Header from '../components/Header';
import { ituLive, type LoginSession } from '../api/client';
import type { Odev } from '../api/ninova';
import OdevItem from '../components/OdevItem';
import KartCard from '../components/KartCard';
import { foodIcon } from '../foodIcons';
import { useRun } from '../components/useRun';

type Food = { Baslik: string; Tarih: string; Yemek: string[] };

export default function HomeScreen({ session }: { session: LoginSession }) {
  const [food, setFood] = useState<Food | null>(null);
  const [odevler, setOdevler] = useState<Odev[]>([]);
  const { run, snackbar } = useRun();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    // Independent calls: one failing section shouldn't blank the others.
    const [f, o] = await Promise.allSettled([ituLive.getFoodMenus(), ituLive.getUpcomingAssignments()]);
    if (f.status === 'fulfilled') setFood({ Baslik: f.value.Baslik, Tarih: f.value.Tarih, Yemek: f.value.Yemek ?? [] });
    if (o.status === 'fulfilled') setOdevler(o.value.OdevList ?? []);
    if ([f, o].every((r) => r.status === 'rejected')) setError('Bağlantı hatası');
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <View style={styles.flex}>
      <Header title={`Merhaba, ${session.FirstName}`} subtitle={session.UnitName} />
      <ScrollView contentContainerStyle={styles.body} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
        {error && <Banner visible actions={[{ label: 'Tekrar dene', onPress: load }]}>{error}</Banner>}
        <KartCard />

        <Card mode="elevated">
          <Card.Title title="Yaklaşan Ödevler" left={(p) => <List.Icon {...p} icon="clipboard-text-clock" />} />
          <Card.Content>
            {odevler.length ? odevler.map((o) => <OdevItem key={o.OdevId} o={o} run={run} />)
              : <Text style={styles.pad}>{loading ? 'Yükleniyor…' : 'Yaklaşan ödev yok.'}</Text>}
          </Card.Content>
        </Card>

        <Card mode="elevated">
          <Card.Title title={food?.Baslik ?? 'Günün Menüsü'} subtitle={food?.Tarih} left={(p) => <List.Icon {...p} icon="silverware-fork-knife" />} />
          <Card.Content>
            {food?.Yemek.length ? food.Yemek.map((y, i) => <List.Item key={i} title={y} left={(p) => <List.Icon {...p} icon={foodIcon('', y)} />} />)
              : <Text style={styles.pad}>{loading ? 'Yükleniyor…' : 'Menü bulunamadı.'}</Text>}
          </Card.Content>
        </Card>

      </ScrollView>
      {snackbar}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 12, gap: 12 },
  pad: { padding: 16 },
});
