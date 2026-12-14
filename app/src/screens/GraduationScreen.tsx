import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Card, List, Text, useTheme } from 'react-native-paper';
import Header from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';
import { Hero, Meter, Pill } from '../components/Tone';
import { kepler, type MezunDers } from '../api/kepler';
import { saveAndShare } from '../api/ninova';

const b64bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const n = (x: number | undefined) => (x == null ? '–' : String(Math.round(x * 10) / 10).replace('.', ','));

function Tile({ label, value, of, ratio }: { label: string; value: string; of?: string; ratio?: number }) {
  return (
    <Card mode="elevated" style={styles.tile}>
      <Card.Content style={styles.tileBody}>
        <Text variant="labelMedium" style={styles.muted}>{label}</Text>
        <Text variant="titleLarge">{value}<Text variant="bodyMedium" style={styles.muted}>{of ? ` / ${of}` : ''}</Text></Text>
        {ratio != null && <Meter value={ratio} tone={ratio >= 1 ? 'ok' : 'info'} />}
      </Card.Content>
    </Card>
  );
}

// "Mezuniyetime ne kaldı": credits vs. required, English credits, internship, and the plan's courses not yet met
// (grouped by semester). Plus the transcript preview PDF.
export default function GraduationScreen() {
  const state = useLoad(async () => {
    const [p] = await kepler.programlar();
    if (!p) throw new Error('Program bilgisi bulunamadı');
    return kepler.mezuniyet(p.ogrenciProgramId);
  });
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const m = state.data;
  const plan = m?.dersPlaniVM ?? {};
  const need = plan.gerekliMezuniyetKredisi;
  const missing = (m?.checkMetMezuniyetList ?? []).filter((c) => !c.isMet);
  const bySem = new Map<number, MezunDers[]>();
  for (const c of missing) { const k = c.donemNo || 99; (bySem.get(k) ?? bySem.set(k, []).get(k)!).push(c); }

  const transcript = async () => {
    setBusy(true); setMsg(null);
    try { await saveAndShare('ITU_Transkript.pdf', b64bytes(await kepler.transkript()), 'application/pdf'); }
    catch (e: any) { setMsg(e?.message ?? 'Transkript alınamadı'); }
    setBusy(false);
  };

  return (
    <View style={styles.flex}>
      <Header title="Mezuniyet" />
      <LoadScroll state={state} empty={!m && !state.loading && 'Veri yok.'}>
        {m && (
          <View style={styles.body}>
            <Hero icon="school-outline" title="Mezuniyet kredisi" value={n(m.metKrediTotal)} suffix={need ? `/ ${n(need)}` : undefined}
              side={{ label: 'GNO', value: m.gpa ? m.gpa.toFixed(2).replace('.', ',') : '–' }}>
              {!!need && (
                <>
                  <Meter value={m.metKrediTotal / need} tone="ok" />
                  <Text variant="bodyMedium" style={{ color: t.colors.onSecondaryContainer, opacity: 0.85 }}>
                    %{Math.min(100, Math.round((m.metKrediTotal / need) * 100))} tamamlandı · {n(Math.max(0, need - m.metKrediTotal))} kredi kaldı
                  </Text>
                </>
              )}
            </Hero>
            <View style={styles.tiles}>
              {m.toplamDersSayisi != null && <Tile label="Ders" value={String(m.tamamlananDersSayisi ?? 0)} of={String(m.toplamDersSayisi)}
                ratio={m.toplamDersSayisi ? (m.tamamlananDersSayisi ?? 0) / m.toplamDersSayisi : undefined} />}
              {!!plan.gerekliIngilizceKredi && <Tile label="İngilizce" value={n(m.metIngKrediTotal ?? 0)} of={n(plan.gerekliIngilizceKredi)}
                ratio={(m.metIngKrediTotal ?? 0) / plan.gerekliIngilizceKredi} />}
              {!!plan.gerekliStajGunu && <Tile label="Staj (gün)" value={String(m.ogrenciTamamlananStaj ?? 0)} of={String(plan.gerekliStajGunu)}
                ratio={(m.ogrenciTamamlananStaj ?? 0) / plan.gerekliStajGunu} />}
            </View>
            <Card mode="elevated" onPress={busy ? undefined : transcript}>
              <Card.Title title="Transkript" subtitle={msg ?? 'Önizleme PDF · aç veya paylaş'} subtitleStyle={msg ? { color: t.colors.error } : undefined}
                left={(p) => <List.Icon {...p} icon="file-pdf-box" />}
                right={(p) => (busy ? <ActivityIndicator style={styles.end} /> : <List.Icon {...p} icon="share-variant-outline" style={styles.end} />)} />
            </Card>
            {!!missing.length && <Text variant="titleMedium" style={styles.section}>Kalan dersler · {missing.length}</Text>}
            {[...bySem].sort(([a], [b]) => a - b).map(([sem, list]) => (
              <Card key={sem} mode="elevated">
                <List.Subheader>{sem < 99 ? `${sem}. yarıyıl` : 'Diğer'}</List.Subheader>
                {list.map((c, i) => (
                  <List.Item key={i} title={c.bransKodu ? `${c.bransKodu}` : c.dersAdi} titleNumberOfLines={2}
                    description={c.bransKodu ? c.dersAdi : 'Seçmeli'} descriptionNumberOfLines={2}
                    left={(p) => <List.Icon {...p} icon={c.crn ? 'progress-clock' : c.bransKodu ? 'book-outline' : 'format-list-checks'} />}
                    right={() => <View style={styles.right}>
                      {c.crn ? <Pill tone="info">alınıyor</Pill> : null}
                      <Text variant="labelLarge" style={styles.muted}>{n(c.kredisiDec)} kr</Text>
                    </View>} />
                ))}
              </Card>
            ))}
          </View>
        )}
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 12, gap: 12 },
  tiles: { flexDirection: 'row', gap: 12 },
  tile: { flex: 1 },
  tileBody: { gap: 6 },
  muted: { opacity: 0.7 },
  section: { paddingHorizontal: 4, paddingTop: 4 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  end: { marginRight: 16 },
});
