import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Banner, List, SegmentedButtons, Text } from 'react-native-paper';
import Header from '../components/Header';
import LinkText from '../components/LinkText';
import { ituLive, type Duyuru, type Mesaj } from '../api/client';
import type { Odev } from '../api/ninova';
import OdevItem from '../components/OdevItem';
import NinovaFiles from '../components/NinovaFiles';
import { useRun } from '../components/useRun';
import { cleanText, fmtDate, parseDate } from '../util';
import { take } from '../prefetch';

type Tab = 'odev' | 'duyuru' | 'mesaj' | 'dosya';

export default function NinovaScreen() {
  const [tab, setTab] = useState<Tab>('odev');
  const [odevler, setOdevler] = useState<Odev[]>([]);
  const [duyurular, setDuyurular] = useState<Duyuru[]>([]);
  const [mesajlar, setMesajlar] = useState<Mesaj[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { run, snackbar } = useRun();

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const r = await (take<Awaited<ReturnType<typeof ituLive.getNinovaFeed>>>('ninova') ?? ituLive.getNinovaFeed());
      // Newest deadline first; open assignments float to the top.
      const now = Date.now();
      setOdevler([...(r.NinovaOdevListesi ?? [])].sort((a, b) => {
        const [da, db] = [+parseDate(a.OdevTeslimBitis), +parseDate(b.OdevTeslimBitis)];
        return (da < now ? 1 : 0) - (db < now ? 1 : 0) || (da < now ? db - da : da - db);
      }));
      setDuyurular(r.NinovaDuyuruListesi ?? []);
      setMesajlar(r.NinovaMesajListesi ?? []);
    } catch (e: any) { setError(e?.message ?? 'Ninova yüklenemedi'); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const empty = (t: string) => <Text style={styles.pad}>{loading ? 'Yükleniyor…' : t}</Text>;

  return (
    <View style={styles.flex}>
      <Header title="Ninova" />
      <SegmentedButtons style={styles.seg} value={tab} onValueChange={(v) => setTab(v as Tab)} buttons={[
        { value: 'odev', label: 'Ödev', icon: 'clipboard-text-outline' },
        { value: 'duyuru', label: 'Duyuru', icon: 'bullhorn-outline' },
        { value: 'mesaj', label: 'Mesaj', icon: 'forum-outline' },
        { value: 'dosya', label: 'Dosya', icon: 'folder-outline' },
      ]} />
      <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
        {error && <Banner visible actions={[{ label: 'Tekrar dene', onPress: load }]}>{error}</Banner>}
        {tab === 'odev' && (odevler.length ? odevler.map((o) => <OdevItem key={o.OdevId} o={o} run={run} />) : empty('Ödev yok.'))}
        {tab === 'duyuru' && (duyurular.length ? duyurular.map((d) => (
          <List.Accordion key={d.DuyuruId} title={d.DuyuruBaslik} description={`${d.DersKodu} · ${fmtDate(d.DuyuruTarihi)}`}
            left={(p) => <List.Icon {...p} icon="bullhorn-outline" />}>
            <LinkText style={styles.body}>{`${cleanText(d.DuyuruAciklama)}\n\n— ${d.YetkiliAdSoyad}`}</LinkText>
          </List.Accordion>
        )) : empty('Duyuru yok.'))}
        {tab === 'dosya' && <NinovaFiles run={run} />}
        {tab === 'mesaj' && (mesajlar.length ? mesajlar.map((m) => (
          <List.Accordion key={m.MBId} title={m.MBTitle} description={`${m.DersKodu} · ${m.DisplayName.trim()} · ${fmtDate(m.PostDateTime)}`}
            left={(p) => <List.Icon {...p} icon="forum-outline" />}>
            <LinkText style={styles.body}>{cleanText(m.MessageText)}</LinkText>
          </List.Accordion>
        )) : empty('Mesaj yok.'))}
      </ScrollView>
      {snackbar}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  seg: { margin: 12 },
  pad: { padding: 24, textAlign: 'center', opacity: 0.7 },
  body: { paddingHorizontal: 24, paddingBottom: 16, lineHeight: 20 },
});
