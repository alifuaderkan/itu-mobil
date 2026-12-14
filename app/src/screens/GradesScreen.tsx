import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Banner, Card, Icon, List, Text, useTheme } from 'react-native-paper';
import Header, { BarSpace } from '../components/Header';
import { kepler, type AkademikDurum, type DonemIciNot, type Donem, type HarfNotu, type KayitliSinif } from '../api/kepler';
import Lazy from '../components/Lazy';
import { take } from '../prefetch';

// "Çarşamba 11:30-13:29 / Ayazağa, … Z-19 - Perşembe 11:30-13:29 / …" → [{ time, place }]. Sessions are split by " - "
// (with spaces; times and room codes use a bare "-").
export const sessions = (s: string) => (s ?? '').split(' - ').map((x) => {
  const [time, ...place] = x.split(' / ');
  return { time: time.trim(), place: place.join(' / ').trim() };
}).filter((x) => x.time);
const shortDays = (s: string) => sessions(s).map((x) => x.time.replace(/^(\S{3})\S*/, '$1')).join(' · ');

const num = (n: number | string | null | undefined) => (n == null ? '–' : String(n));

// Semesters (newest first), GPA of the last graded semester, this term's classes A→Z. Prefetched at app start.
export async function fetchKepler() {
  const ds = [...await kepler.donemler()].sort((a, b) => b.akademikDonemId - a.akademikDonemId);
  const last = ds.find((d) => d.sonAkademikDurumDonemId) ?? ds[1] ?? ds[0];
  const [st, sc] = await Promise.all([last && kepler.akademikDurum(last.akademikDonemId), ds[0] && kepler.siniflar(ds[0].akademikDonemId)]);
  return { ds, st: st ?? null, sc: [...(sc ?? [])].sort((a, b) => `${a.bransKodu} ${a.dersKodu}`.localeCompare(`${b.bransKodu} ${b.dersKodu}`, 'tr')) };
}

export default function GradesScreen() {
  const theme = useTheme();
  const [donemler, setDonemler] = useState<Donem[]>([]);
  const [durum, setDurum] = useState<AkademikDurum | null>(null);
  const [siniflar, setSiniflar] = useState<KayitliSinif[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { ds, st, sc } = await (take<Awaited<ReturnType<typeof fetchKepler>>>('kepler') ?? fetchKepler());
      setDonemler(ds); setDurum(st); setSiniflar(sc);
    } catch (e: any) { setError(e?.message ?? 'Notlar yüklenemedi'); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <View style={styles.flex}>
      <Header title="Kepler" />
      <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
        {error && <Banner visible actions={[{ label: 'Tekrar dene', onPress: load }]}>{error}</Banner>}
        {durum && (
          <Card style={styles.card} mode="contained"
            theme={{ colors: { surfaceVariant: theme.colors.secondaryContainer, onSurface: theme.colors.onSecondaryContainer } }}>
            <Card.Content style={styles.row}>
              <View><Text variant="labelMedium">GNO</Text><Text variant="headlineMedium">{num(durum.genelNotOrtalamasi)}</Text></View>
              <View><Text variant="labelMedium">Dönem</Text><Text variant="headlineMedium">{num(durum.donemlikNotOrtalamasi)}</Text></View>
              <View><Text variant="labelMedium">Kredi</Text><Text variant="headlineMedium">{num(durum.alinanKredi)}</Text></View>
            </Card.Content>
          </Card>
        )}
        {!!siniflar.length && <List.Subheader>{donemler[0]?.akademikDonemAdi} · dönem içi</List.Subheader>}
        {siniflar.map((s) => (
          <Lazy<DonemIciNot> key={s.sinifId} title={`${s.bransKodu} ${s.dersKodu} · ${s.dersAdiTR}`} description={shortDays(s.yerZamanBilgiTR)} load={() => kepler.donemIci(s.sinifId)} empty="Not girilmemiş."
            header={sessions(s.yerZamanBilgiTR).map((x, i) => (
              <View key={i} style={styles.session}>
                <View style={styles.line}><Icon source="clock-outline" size={16} /><Text variant="bodyMedium">{x.time}</Text></View>
                {!!x.place && <View style={styles.line}><Icon source="map-marker-outline" size={16} /><Text variant="bodyMedium" style={styles.flex}>{x.place}</Text></View>}
              </View>
            ))}
            render={(n, i) => (
              <List.Item key={i} title={n.degerlendirmeOlcutuAdi} right={() => <Text variant="titleMedium" style={styles.val}>{num(n.not)}</Text>}
                description={`%${n.degerlendirmeKatkisi} · ort ${num(n.ortalama)}${n.sinifSirasi ? ` · ${n.sinifSirasi}/${n.ogrenciSayisi}` : ''}`} />
            )} />
        ))}
        {!!donemler.length && <List.Subheader>Harf notları</List.Subheader>}
        {donemler.map((d) => (
          <Lazy<HarfNotu> key={d.akademikDonemId} title={d.akademikDonemAdi} load={() => kepler.harfNotlari(d.akademikDonemId)} empty="Not girilmemiş."
            render={(h) => (
              <List.Item key={h.crn} title={`${h.bransKodu} ${h.dersKodu}`} description={h.dersAdiTR}
                right={() => <Text variant="titleMedium" style={styles.val}>{h.harfNotu || '–'}</Text>} />
            )} />
        ))}
        {!donemler.length && !error && <Text style={styles.pad}>{loading ? 'OBS\'ye bağlanılıyor…' : 'Veri yok.'}</Text>}
        <BarSpace />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { margin: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-around' },
  val: { alignSelf: 'center', paddingRight: 8 },
  session: { paddingHorizontal: 16, paddingVertical: 6, gap: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pad: { padding: 16, textAlign: 'center', opacity: 0.7 },
});
