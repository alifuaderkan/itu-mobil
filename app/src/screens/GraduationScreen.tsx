import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, List, ProgressBar, Text } from 'react-native-paper';
import Header from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';
import { kepler } from '../api/kepler';
import { saveAndShare } from '../api/ninova';

const b64bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

// "Mezuniyetime ne kaldı": credits vs. required, and the plan's courses not yet met. Plus the transcript preview PDF.
export default function GraduationScreen() {
  const state = useLoad(async () => {
    const [p] = await kepler.programlar();
    if (!p) throw new Error('Program bilgisi bulunamadı');
    return kepler.mezuniyet(p.ogrenciProgramId);
  });
  const [busy, setBusy] = useState<string | null>(null);
  const m = state.data;
  const need = m?.dersPlaniVM?.gerekliMezuniyetKredisi, needEn = m?.dersPlaniVM?.gerekliIngilizceKredi;
  const missing = (m?.checkMetMezuniyetList ?? []).filter((c) => !c.isMet).sort((a, b) => (a.donemNo || 99) - (b.donemNo || 99));

  const transcript = async () => {
    setBusy('Transkript alınıyor…');
    try { await saveAndShare('ITU_Transkript.pdf', b64bytes(await kepler.transkript()), 'application/pdf'); setBusy(null); }
    catch (e: any) { setBusy(e?.message ?? 'Transkript alınamadı'); }
  };

  return (
    <View style={styles.flex}>
      <Header title="Mezuniyet" />
      <LoadScroll state={state} empty={!m && !state.loading && 'Veri yok.'}>
        {m && (
          <Card style={styles.card} mode="contained">
            <Card.Content style={styles.gap}>
              <Text variant="titleMedium">Kredi: {m.metKrediTotal}{need ? ` / ${need}` : ''}</Text>
              {!!need && <ProgressBar progress={Math.min(1, m.metKrediTotal / need)} />}
              {!!needEn && <Text variant="bodyMedium">İngilizce kredi: {m.metIngKrediTotal ?? 0} / {needEn}</Text>}
              <Text variant="bodyMedium">GNO: {m.gpa}</Text>
            </Card.Content>
          </Card>
        )}
        <Button icon="file-pdf-box" mode="contained-tonal" style={styles.btn} onPress={transcript} disabled={busy === 'Transkript alınıyor…'}>
          Transkripti aç / paylaş
        </Button>
        {!!busy && <Text style={styles.note}>{busy}</Text>}
        {!!missing.length && <List.Subheader>Henüz tamamlanmayan ({missing.length})</List.Subheader>}
        {missing.map((c, i) => (
          <List.Item key={i} title={c.bransKodu ? `${c.bransKodu} · ${c.dersAdi}` : c.dersAdi}
            description={`${c.donemNo && c.donemNo < 99 ? `${c.donemNo}. yarıyıl · ` : ''}${c.kredisiDec} kredi${c.harfNotu ? ` · ${c.harfNotu}` : ''}`} />
        ))}
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { margin: 12 },
  gap: { gap: 8 },
  btn: { marginHorizontal: 12, alignSelf: 'flex-start' },
  note: { paddingHorizontal: 16, paddingTop: 6, opacity: 0.7 },
});
