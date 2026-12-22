import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { ActivityIndicator, Banner, Button, Card, Chip, HelperText, Icon, IconButton, List, Searchbar, SegmentedButtons, Text, TextInput, useTheme } from 'react-native-paper';
import { BarSpace, Header, Hero, Lazy, ListGroup, LoadScroll, Meter, Pill, Placeholder, haptic, type LoadMode, type Tone, useLoad, useQuiet, useTone, RefreshControl, humanError } from './ui';
import { cached, fresh, swr, findExamSeat, type SeatResult, type AkademikDurum, type CatalogCourse as Course, type Donem, type DonemIciNot, type Final, type HarfNotu, type KayitliSinif, kepler, type MezunDers, myDepartments, planPrereqs, saveAndShare, searchCourses, unlocks } from './api';
import { allowedUrl, type Att, attendance, termWeeks, validNo, GRADE_POINTS, GRADES, gradedCredits, MIN_RATE, type Planned, prereqGroups, prereqSvg, simulate, take } from './logic';

// ─── GradesScreen ────────────────────────────────────────────────────────────────────────────────────────
// "Çarşamba 11:30-13:29 / Ayazağa, … Z-19 - Perşembe 11:30-13:29 / …" → [{ time, place }]. Sessions are split by " - "
// (with spaces; times and room codes use a bare "-").
export const sessions = (s: string) => (s ?? '').split(' - ').map((x) => {
  const [time, ...place] = x.split(' / ');
  return { time: time.trim(), place: place.join(' / ').trim() };
}).filter((x) => x.time);
const shortDays = (s: string) => sessions(s).map((x) => x.time.replace(/^(\S{3})\S*/, '$1')).join(' · ');

const num = (n: number | string | null | undefined) => (n == null ? '–' : String(n));

// Semesters (newest first), GPA of the last graded semester, this term's classes A→Z. Prefetched at app start.
export const fetchKepler = () => cached('kepler', fetchKeplerLive);
async function fetchKeplerLive() {
  const ds = [...await kepler.donemler()].sort((a, b) => b.akademikDonemId - a.akademikDonemId);
  const last = ds.find((d) => d.sonAkademikDurumDonemId) ?? ds[1] ?? ds[0];
  const [st, sc] = await Promise.all([last && kepler.akademikDurum(last.akademikDonemId), ds[0] && kepler.siniflar(ds[0].akademikDonemId)]);
  return { ds, st: st ?? null, sc: [...(sc ?? [])].sort((a, b) => `${a.bransKodu} ${a.dersKodu}`.localeCompare(`${b.bransKodu} ${b.dersKodu}`, 'tr')) };
}

export function GradesScreen() {
  const theme = useTheme();
  const [donemler, setDonemler] = useState<Donem[]>([]);
  const [durum, setDurum] = useState<AkademikDurum | null>(null);
  const [siniflar, setSiniflar] = useState<KayitliSinif[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (mode?: LoadMode) => {
    if (mode !== 'quiet') setLoading(true);
    setError(null);
    try {
      const { ds, st, sc } = await ((mode === 'force' ? undefined : take<Awaited<ReturnType<typeof fetchKepler>>>('kepler')) ?? fresh(mode === 'force', fetchKepler));
      setDonemler(ds); setDurum(st); setSiniflar(sc);
    } catch (e) { setError(humanError(e)); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);
  useQuiet(load);

  return (
    <View style={styles.flex}>
      <Header title="Kepler" />
      <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load('force')} />}>
        {error && <Banner visible actions={[{ label: 'Tekrar dene', onPress: () => load('force') }]}>{error}</Banner>}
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
        <ListGroup>{siniflar.map((s) => (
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
        ))}</ListGroup>
        {!!donemler.length && <List.Subheader>Harf notları</List.Subheader>}
        <ListGroup>{donemler.map((d) => (
          <Lazy<HarfNotu> key={d.akademikDonemId} title={d.akademikDonemAdi} load={() => kepler.harfNotlari(d.akademikDonemId)} empty="Not girilmemiş."
            render={(h) => (
              <List.Item key={h.crn} title={`${h.bransKodu} ${h.dersKodu}`} description={h.dersAdiTR}
                right={() => <Text variant="titleMedium" style={styles.val}>{h.harfNotu || '–'}</Text>} />
            )} />
        ))}</ListGroup>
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

// ─── AttendanceScreen ────────────────────────────────────────────────────────────────────────────────────
const toneOf = (a: Att | null): Tone => (!a ? 'muted' : a.left < 0 ? 'bad' : a.left <= 2 ? 'warn' : 'ok');
export const pct = (n: number) => `%${Math.round(n)}`;

// This term's classes: attendance rate so far, hours missed, and how many more the %70 rule allows.
export async function fetchAttendance() {
  const force = swr.force; // pull-to-refresh covers the second round of calls too
  const { ds, sc } = await fetchKepler();
  // Cached per class, so one failed class falls back to its own last copy.
  const ys = await fresh(force, () => Promise.all(sc.map((s) => cached(`yoklama:${s.sinifId}`, () => kepler.yoklama(s.sinifId)).catch(() => null))));
  const weeks = termWeeks(ds[0]?.donemKodu);
  const rows = sc.map((s, i) => ({ s, a: attendance(ys[i]?.katilim, ys[i]?.yoklamaHaftaListe, weeks) }));
  // Most at risk first; courses without data last.
  return rows.sort((x, y) => (x.a?.left ?? 1e9) - (y.a?.left ?? 1e9));
}

export function AttendanceScreen() {
  const state = useLoad(fetchAttendance);
  const tone = useTone();
  const rows = state.data ?? [];
  const known = rows.flatMap((r) => (r.a ? [r.a] : []));
  const held = known.reduce((n, a) => n + a.held, 0), attended = known.reduce((n, a) => n + a.attended, 0);
  const absent = known.reduce((n, a) => n + a.absent, 0);
  const worst = rows[0]?.a ? rows[0] : null;

  return (
    <View style={attendanceStyles.flex}>
      <Header title="Devamsızlık" />
      <LoadScroll state={state} empty={!rows.length && 'Bu dönem kayıtlı ders yok.'}>
        {!!known.length && (
          <View style={attendanceStyles.body}>
            <Hero icon="account-check-outline" title="Bu dönem katılım" value={held ? pct((attended / held) * 100) : '–'}
              side={{ label: 'Devamsızlık', value: `${absent} saat` }}>
              {worst?.a && (
                <Text variant="bodyMedium" style={attendanceStyles.heroNote}>
                  {worst.a.left < 0 ? `${worst.s.bransKodu} ${worst.s.dersKodu} sınırı aştı.`
                    : worst.a.left <= 2 ? `En az hak: ${worst.s.bransKodu} ${worst.s.dersKodu} · ${worst.a.left} saat kaldı`
                    : 'Bütün derslerde sınırın rahatça üstündesin.'}
                </Text>
              )}
            </Hero>
            {rows.map(({ s, a }) => {
              const t = toneOf(a);
              return (
                <Card key={s.sinifId} mode="elevated">
                  <Card.Content style={attendanceStyles.card}>
                    <View style={attendanceStyles.row}>
                      <View style={attendanceStyles.flex}>
                        <Text variant="titleMedium">{s.bransKodu} {s.dersKodu}</Text>
                        <Text variant="bodyMedium" style={attendanceStyles.muted} numberOfLines={1}>{s.dersAdiTR}</Text>
                      </View>
                      <Pill tone={t}>{a ? pct(a.rate) : '–'}</Pill>
                    </View>
                    {a ? (
                      <>
                        <Meter value={a.rate / 100} tone={t} marker={MIN_RATE / 100} />
                        <View style={attendanceStyles.row}>
                          <Text variant="bodySmall" style={attendanceStyles.muted}>{a.attended}/{a.held} saat katıldın · dönem {a.total} saat</Text>
                          <Text variant="labelMedium" style={{ color: tone(t) }}>
                            {a.left < 0 ? `${-a.left} saat aşıldı` : a.left === 0 ? 'Hak kalmadı' : `${a.left} saat hakkın var`}
                          </Text>
                        </View>
                      </>
                    ) : <Text variant="bodySmall" style={attendanceStyles.muted}>Henüz yoklama girilmemiş.</Text>}
                  </Card.Content>
                </Card>
              );
            })}
            <Text variant="bodySmall" style={attendanceStyles.note}>Hak, dönem saatlerinin %{100 - MIN_RATE}'ine göre hesaplanır; bazı derslerde sınır daha sıkı olabilir.</Text>
          </View>
        )}
      </LoadScroll>
    </View>
  );
}

const attendanceStyles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 12, gap: 12 },
  card: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  muted: { opacity: 0.7 },
  heroNote: { opacity: 0.85 },
  note: { opacity: 0.6, paddingHorizontal: 4 },
});

// ─── PrereqScreen ────────────────────────────────────────────────────────────────────────────────────────
type Hit = Course & { opens: string[] };

// Önşartlar. Default: the department's plan as a dependency diagram (semester columns, arrows prerequisite → course);
// the old per-course search list is one tap away. Departments: ÇAP students see all of theirs, a transfer student
// (yatay geçiş) starts on the current one (see orderPrograms), and any department can be picked by hand.
export function PrereqScreen() {
  const [mode, setMode] = useState<'diagram' | 'list'>('diagram');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Hit[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); // a lookup is pending: show the shimmer, not the previous query's rows or "not found"
  const t = useTheme();
  const open = (code: string) => { setQ(code); setMode('list'); };
  useEffect(() => {
    let live = true;
    setBusy(q.trim().length >= 2);
    const h = setTimeout(async () => {
      try {
        const found = await searchCourses(q);
        const hits = await Promise.all(found.slice(0, 15).map(async (c) => ({ ...c, opens: await unlocks(c.code) })));
        if (live) { setRows(hits); setErr(null); }
      } catch (e) { if (live) setErr(humanError(e)); }
      if (live) setBusy(false);
    }, 250);
    return () => { live = false; clearTimeout(h); };
  }, [q]);

  return (
    <View style={prereqStyles.flex}>
      <Header title="Önşartlar" />
      <SegmentedButtons style={prereqStyles.search} value={mode} onValueChange={(v) => setMode(v as 'diagram' | 'list')}
        buttons={[{ value: 'diagram', label: 'Diyagram', icon: 'graph-outline' }, { value: 'list', label: 'Liste', icon: 'format-list-bulleted' }]} />
      {mode === 'diagram' ? <PlanDiagrams onOpen={open} /> : <>
      <Searchbar placeholder="Ders kodu (ör. BLG 223E)" value={q} onChangeText={setQ} style={prereqStyles.search} autoCapitalize="characters" autoCorrect={false} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={prereqStyles.body}>
        {err && <Text style={prereqStyles.pad}>{err}</Text>}
        {busy && <Placeholder lines={4} />}
        {!busy && !rows.length && !err && (
          <View style={prereqStyles.empty}>
            <Icon source="sitemap-outline" size={40} color={t.colors.onSurfaceVariant} />
            <Text style={prereqStyles.pad}>{q.trim().length < 2 ? 'Bir ders kodu yaz; önşartlarını ve açtığı dersleri göster.' : 'Ders bulunamadı.'}</Text>
          </View>
        )}
        {!busy && rows.map((c) => {
          const groups = c.prereq === 'Yok' ? [] : prereqGroups(c.prereq);
          return (
            <Card key={c.code} mode="elevated">
              <Card.Title title={c.code} subtitle={c.title} subtitleNumberOfLines={2} titleVariant="titleLarge" />
              <Card.Content style={prereqStyles.card}>
                {c.prereq === 'Yok' ? (
                  <View style={prereqStyles.line}><Icon source="check-circle-outline" size={18} color={t.colors.primary} /><Text variant="bodyMedium">Önşartı yok</Text></View>
                ) : groups.length ? groups.map((g, i) => (
                  <View key={i} style={prereqStyles.group}>
                    <Text variant="labelMedium" style={prereqStyles.muted}>{i ? 've ' : ''}{g.length > 1 ? 'biri yeterli' : 'gerekli'}</Text>
                    <View style={prereqStyles.chips}>
                      {g.map((r) => (
                        <Chip key={r.code} compact icon="book-outline" onPress={() => setQ(r.code)}>{r.code}{r.min ? ` · ${r.min}` : ''}</Chip>
                      ))}
                    </View>
                  </View>
                )) : <Text variant="bodyMedium">{c.prereq}</Text>}
                {!!c.opens.length && (
                  <View style={prereqStyles.group}>
                    <Text variant="labelMedium" style={prereqStyles.muted}>Bu dersi verince açılanlar · {c.opens.length}</Text>
                    <View style={prereqStyles.chips}>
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
      </>}
    </View>
  );
}

// Tap a course: its prerequisites/unlocks light up; tap it again: open it in the list.
const DIAGRAM_JS = `var E=[].slice.call(document.querySelectorAll('path')),N=[].slice.call(document.querySelectorAll('g[data-c]')),sel=null;
function hl(c){sel=c;var ln={};if(c)ln[c]=1;E.forEach(function(e){var on=!c||e.dataset.a==c||e.dataset.b==c;e.setAttribute('opacity',c?(on?1:.06):.45);if(on&&c){ln[e.dataset.a]=1;ln[e.dataset.b]=1}});
N.forEach(function(g){g.setAttribute('opacity',!c||ln[g.dataset.c]?1:.25)})}
document.addEventListener('click',function(ev){var g=ev.target.closest&&ev.target.closest('g[data-c]');if(!g){hl(null);return}var c=g.dataset.c;if(sel==c){hl(null);window.ReactNativeWebView.postMessage('o'+c)}else{hl(c);window.ReactNativeWebView.postMessage('s'+c)}});`;

function PlanDiagram({ sems, height, onOpen }: { sems: string[][]; height: number; onOpen: (code: string) => void }) {
  const t = useTheme(), c = t.colors;
  const [pre, setPre] = useState<Record<string, string> | null>(null);
  useEffect(() => { planPrereqs(sems).then(setPre, () => setPre({})); }, [sems]);
  const source = useMemo(() => pre && ({
    html: `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=.2,maximum-scale=4"><body style="margin:0;background:${c.surface}">`
      + prereqSvg(sems, pre, { bg: c.surface, box: c.surfaceVariant, line: c.outline, text: c.onSurface, accent: c.primary, muted: c.onSurfaceVariant }).svg
      + `<script>${DIAGRAM_JS}</script>`, baseUrl: 'https://localhost/',
  }), [pre, sems, c]);
  if (!source) return <ActivityIndicator style={{ height }} />;
  return <WebView style={{ height, backgroundColor: c.surface }} source={source} originWhitelist={['*']} nestedScrollEnabled onMessage={(e) => { const m = e.nativeEvent.data; if (m[0] === 's') haptic.select(); else { haptic.confirm(); onOpen(m.slice(1)); } }} />;
}

// Department chips (mine first) + manual picker + the diagram(s) of the chosen department(s).
function PlanDiagrams({ onOpen }: { onOpen: (code: string) => void }) {
  const state = useLoad(myDepartments);
  const [sel, setSel] = useState<string[] | null>(null);
  const [picker, setPicker] = useState(false);
  const [find, setFind] = useState('');
  const { height } = useWindowDimensions();
  const t = useTheme();
  const d = state.data;
  const shown = sel ?? (d ? (d.cap ? d.mine : d.mine.slice(0, 1)) : []);
  const names = d ? Object.keys(d.plans).filter((k) => k.toLocaleLowerCase('tr').includes(find.trim().toLocaleLowerCase('tr'))).sort((a, b) => a.localeCompare(b, 'tr')) : [];
  return (
    <LoadScroll state={state}>
      {d && <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={prereqStyles.chips}>
          {d.cap && d.mine.length > 1 && <Chip compact icon="layers-outline" selected={shown.length > 1} onPress={() => setSel(d.mine)}>Hepsi</Chip>}
          {d.mine.map((k) => <Chip key={k} compact selected={shown.length === 1 && shown[0] === k} onPress={() => setSel([k])}>{k}</Chip>)}
          <Chip compact mode="outlined" icon="magnify" selected={picker} onPress={() => setPicker(!picker)}>Bölüm seç</Chip>
        </ScrollView>
        {picker && (
          <View style={prereqStyles.picker}>
            <Searchbar placeholder="Bölüm ara" value={find} onChangeText={setFind} />
            <ScrollView style={prereqStyles.pickList} nestedScrollEnabled keyboardShouldPersistTaps="handled">
              {names.slice(0, 40).map((k) => <List.Item key={k} title={k} titleNumberOfLines={2} onPress={() => { setSel([k]); setPicker(false); }} />)}
            </ScrollView>
          </View>
        )}
        {!shown.length && <View style={prereqStyles.empty}><Icon source="sitemap-outline" size={40} color={t.colors.onSurfaceVariant} /><Text style={prereqStyles.pad}>Bölümünü yukarıdan seç.</Text></View>}
        <View style={prereqStyles.body}>
          {shown.map((k) => d.plans[k] && (
            <View key={k} style={prereqStyles.group}>
              {shown.length > 1 && <Text variant="titleSmall">{k}</Text>}
              <PlanDiagram sems={d.plans[k]} height={shown.length > 1 ? 360 : Math.max(320, height * 0.62)} onOpen={onOpen} />
            </View>
          ))}
          {!!shown.length && <Text variant="bodySmall" style={prereqStyles.note}>Bir derse dokun: önşartları ve açtığı dersler öne çıkar. Aynı derse tekrar dokun: ayrıntısı. Kesikli ok: biri yeterli. Seçmeli dersler gösterilmez.</Text>}
          <BarSpace />
        </View>
      </>}
    </LoadScroll>
  );
}

const prereqStyles = StyleSheet.create({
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
  note: { opacity: 0.6, paddingHorizontal: 4 },
  picker: { paddingHorizontal: 12, gap: 6 },
  pickList: { maxHeight: 260 },
});

// ─── GraduationScreen ────────────────────────────────────────────────────────────────────────────────────
const b64bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const n = (x: number | undefined) => (x == null ? '–' : String(Math.round(x * 10) / 10).replace('.', ','));

function Tile({ label, value, of, ratio }: { label: string; value: string; of?: string; ratio?: number }) {
  return (
    <Card mode="elevated" style={graduationStyles.tile}>
      <Card.Content style={graduationStyles.tileBody}>
        <Text variant="labelMedium" style={graduationStyles.muted}>{label}</Text>
        <Text variant="titleLarge">{value}<Text variant="bodyMedium" style={graduationStyles.muted}>{of ? ` / ${of}` : ''}</Text></Text>
        {ratio != null && <Meter value={ratio} tone={ratio >= 1 ? 'ok' : 'info'} />}
      </Card.Content>
    </Card>
  );
}

// "Mezuniyetime ne kaldı": credits vs. required, English credits, internship, and the plan's courses not yet met
// (grouped by semester). Plus the transcript preview PDF.
export function GraduationScreen() {
  const state = useLoad(async () => {
    const ps = await kepler.mezuniyetler();
    if (!ps.length) throw new Error('Program bilgisi bulunamadı');
    return ps;
  });
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const ps = state.data ?? [];
  // Default to the program with the most credits, not the first (after a department change the first can be empty).
  const best = ps.reduce((b, x, i) => (x.m.metKrediTotal > ps[b].m.metKrediTotal ? i : b), 0);
  const m = ps[pick ?? best]?.m;
  const plan = m?.dersPlaniVM ?? {};
  const need = plan.gerekliMezuniyetKredisi;
  const missing = (m?.checkMetMezuniyetList ?? []).filter((c) => !c.isMet);
  const bySem = new Map<number, MezunDers[]>();
  for (const c of missing) { const k = c.donemNo || 99; (bySem.get(k) ?? bySem.set(k, []).get(k)!).push(c); }

  const transcript = async () => {
    setBusy(true); setMsg(null);
    try { await saveAndShare('ITU_Transkript.pdf', b64bytes(await kepler.transkript()), 'application/pdf'); }
    catch (e) { setMsg(humanError(e)); }
    setBusy(false);
  };

  return (
    <View style={graduationStyles.flex}>
      <Header title="Mezuniyet" />
      <LoadScroll state={state} empty={!m && !state.loading && 'Veri yok.'}>
        {m && (
          <View style={graduationStyles.body}>
            {ps.length > 1 && (
              <View style={graduationStyles.programs}>
                {ps.map((x, i) => <Chip key={i} selected={i === (pick ?? best)} showSelectedOverlay onPress={() => setPick(i)}>{x.ad}</Chip>)}
              </View>
            )}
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
            <View style={graduationStyles.tiles}>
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
                right={(p) => (busy ? <ActivityIndicator style={graduationStyles.end} /> : <List.Icon {...p} icon="share-variant-outline" style={graduationStyles.end} />)} />
            </Card>
            {!!missing.length && <Text variant="titleMedium" style={graduationStyles.section}>Kalan dersler · {missing.length}</Text>}
            {[...bySem].sort(([a], [b]) => a - b).map(([sem, list]) => (
              <Card key={sem} mode="elevated">
                <List.Subheader>{sem < 99 ? `${sem}. yarıyıl` : 'Diğer'}</List.Subheader>
                {list.map((c, i) => (
                  <List.Item key={i} title={c.bransKodu ? `${c.bransKodu}` : c.dersAdi} titleNumberOfLines={2}
                    description={c.bransKodu ? c.dersAdi : 'Seçmeli'} descriptionNumberOfLines={2}
                    left={(p) => <List.Icon {...p} icon={c.crn ? 'progress-clock' : c.bransKodu ? 'book-outline' : 'format-list-checks'} />}
                    right={() => <View style={graduationStyles.right}>
                      {c.crn ? <Pill tone="info">alınıyor</Pill> : null}
                      <Text variant="labelLarge" style={graduationStyles.muted}>{n(c.kredisiDec)} kr</Text>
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

const graduationStyles = StyleSheet.create({
  programs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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

// ─── GpaScreen ───────────────────────────────────────────────────────────────────────────────────────────
type Row = Planned & { text: string; name: string };
const blank = (i: number): Row => ({ credit: 3, text: '3', grade: 'BB', name: `Ders ${i}` });
const fmt = (x: number) => x.toFixed(2).replace('.', ',');

// Starts from the current GNO/credits (Kepler) and adds planned courses. Edits stay on screen only.
export function GpaScreen() {
  // Cumulative credits come from the graduation check list (see gradedCredits); missing → only the term view works.
  const state = useLoad(async () => {
    const [k, m] = await Promise.all([fetchKepler(),
      kepler.mezuniyetler().catch(() => [])]);
    return { ...k, total: Math.max(0, ...m.map((x) => gradedCredits(x.m.checkMetMezuniyetList ?? []))) };
  });
  const t = useTheme();
  const tone = useTone();
  const [rows, setRows] = useState<Row[]>([blank(1)]);
  const [termPick, setTerm] = useState(false);
  const st = state.data?.st;
  const gno = st?.genelNotOrtalamasi ?? 0, dno = st?.donemlikNotOrtalamasi ?? 0, cr = state.data?.total ?? 0;
  const canAll = cr > 0 || gno === 0; // first-term students have no history, so "all terms" = this term
  const term = termPick || !canAll;
  const next = term ? simulate(0, 0, rows) : simulate(gno, cr, rows);
  const base = term ? dno : gno;
  const delta = next - base;
  const added = rows.reduce((n, r) => n + (r.credit > 0 && r.grade in GRADE_POINTS ? r.credit : 0), 0);
  const set = (i: number, p: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const on = t.colors.onSecondaryContainer;

  return (
    <View style={gpaStyles.flex}>
      <Header title="GPA Simülatörü" />
      <LoadScroll state={state}>
        <View style={gpaStyles.body}>
          <Hero icon="calculator-variant-outline" title={term ? 'Tahmini dönem ortalaması' : 'Tahmini GNO · tüm dönemler'}
            value={fmt(next)} suffix="/ 4,00" side={{ label: term ? 'Geçen dönem' : 'Şu anki GNO', value: fmt(base) }}
            onPress={canAll ? () => setTerm(!termPick) : undefined}
            hint={canAll ? (term ? 'Tüm dönemleri kapsayan GNO\'ya geçer' : 'Yalnızca bu dönemin ortalamasına geçer') : undefined}>
            <Text variant="titleSmall" style={{ color: Math.abs(delta) < 0.005 ? on : tone(delta > 0 ? 'ok' : 'bad') }}>
              {Math.abs(delta) < 0.005 ? 'Değişmiyor' : `${delta > 0 ? '▲ +' : '▼ '}${fmt(delta)}`}
              <Text variant="bodyMedium" style={{ color: on, opacity: 0.8 }}>  ·  {term ? `bu dönem ${added} kredi` : `${cr} + ${added} kredi`}</Text>
            </Text>
            {/* Say what the number is, and that tapping switches it. */}
            <View style={gpaStyles.mode}>
              <Icon source={canAll ? 'swap-horizontal' : 'information-outline'} size={16} color={on} />
              <Text variant="bodySmall" style={[gpaStyles.flex, { color: on, opacity: 0.85 }]}>
                {!canAll ? 'Toplam kredin alınamadı; yalnızca eklediğin derslerin ortalaması gösteriliyor.'
                  : term ? 'Yalnızca eklediğin dersler, geçen dönemle kıyaslanır. Tüm dönemler için dokun.'
                  : `Geçmiş ${cr} kredinin hepsi dahil. Sadece bu dönemin ortalaması için dokun.`}
              </Text>
            </View>
          </Hero>
          {rows.map((r, i) => (
            <Card key={i} mode="elevated">
              <Card.Content style={gpaStyles.card}>
                <View style={gpaStyles.row}>
                  <TextInput mode="outlined" dense label="Ders" value={r.name} onChangeText={(v) => set(i, { name: v })} style={gpaStyles.flex} />
                  <TextInput mode="outlined" dense label="Kredi" keyboardType="decimal-pad" value={r.text} style={gpaStyles.credit}
                    onChangeText={(v) => set(i, { text: v, credit: parseFloat(v.replace(',', '.')) || 0 })} />
                  <IconButton icon="close" onPress={() => setRows((x) => x.filter((_, j) => j !== i))} accessibilityLabel="Dersi sil" />
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={gpaStyles.chips}>
                  {GRADES.map((g) => (
                    <Chip key={g} compact selected={r.grade === g} showSelectedOverlay mode={r.grade === g ? 'flat' : 'outlined'}
                      onPress={() => set(i, { grade: g })}>{g}</Chip>
                  ))}
                </ScrollView>
              </Card.Content>
            </Card>
          ))}
          <Button icon="plus" mode="contained-tonal" style={gpaStyles.add} onPress={() => setRows((x) => [...x, blank(x.length + 1)])}>Ders ekle</Button>
          <Text variant="bodySmall" style={gpaStyles.note}>Tekrar alınan dersin eski notu düşülmez; sonuç yaklaşıktır.</Text>
        </View>
      </LoadScroll>
    </View>
  );
}

const gpaStyles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 12, gap: 12 },
  card: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  credit: { width: 84 },
  chips: { gap: 6, paddingVertical: 2 },
  add: { alignSelf: 'flex-start' },
  note: { opacity: 0.6, paddingHorizontal: 4 },
  mode: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});

// ─── FinalsScreen ────────────────────────────────────────────────────────────────────────────────────────
export type Exam = { f: Final; start: Date; days: number };
export const time = (d: Date) => d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
export const room = (f: Final) => f.finalMekanList?.map((m) => m.derslikKodu).filter(Boolean).join(', ') || 'Derslik belli değil';
export const daysLabel = (n: number) => (n <= 0 ? 'Bugün' : n === 1 ? 'Yarın' : `${n} gün`);
const finalsToneOf = (n: number): Tone => (n <= 1 ? 'bad' : n <= 3 ? 'warn' : 'info');

// Upcoming finals of the current term (Kepler dates are local time, no offset), soonest first.
export async function fetchFinals(): Promise<Exam[]> {
  const force = swr.force;
  const id = (await fetchKepler()).ds[0]?.akademikDonemId;
  if (!id) return [];
  const list = await fresh(force, () => cached(`finals:${id}`, () => kepler.finalTakvimi(id)));
  const now = Date.now(), today = new Date().setHours(0, 0, 0, 0);
  return list.filter((f) => new Date(f.bitisTarihi).getTime() >= now)
    .map((f) => { const start = new Date(f.baslangicTarihi); return { f, start, days: Math.round((new Date(start).setHours(0, 0, 0, 0) - today) / 86400000) }; })
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

export function FinalsScreen() {
  const state = useLoad(fetchFinals);
  const t = useTheme();
  const rows = state.data ?? [];
  const [next, ...rest] = rows;

  return (
    <View style={finalsStyles.flex}>
      <Header title="Final Takvimi" subtitle={rows.length ? `${rows.length} sınav kaldı` : undefined} />
      <LoadScroll state={state} empty={!rows.length && 'Yaklaşan final sınavı yok.'}>
        {next && (
          <View style={finalsStyles.body}>
            <Hero icon="calendar-clock" title="Sıradaki final" value={next.days <= 1 ? daysLabel(next.days) : next.days}
              suffix={next.days > 1 ? 'gün' : undefined}
              side={{ label: next.start.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', weekday: 'short' }), value: time(next.start) }}>
              <Text variant="titleMedium" style={{ color: t.colors.onSecondaryContainer }}>{next.f.dersKodu} · {next.f.dersAdiTR}</Text>
              <View style={finalsStyles.line}>
                <Icon source="map-marker-outline" size={16} color={t.colors.onSecondaryContainer} />
                <Text variant="bodyMedium" style={{ color: t.colors.onSecondaryContainer }}>{room(next.f)}</Text>
              </View>
            </Hero>
            {rest.map(({ f, start, days }) => (
              <Card key={`${f.dersKodu}-${start.getTime()}`} mode="elevated">
                <Card.Content style={finalsStyles.row}>
                  <View style={[finalsStyles.date, { backgroundColor: t.colors.surfaceVariant }]}>
                    <Text variant="headlineSmall" style={finalsStyles.dateDay}>{start.getDate()}</Text>
                    <Text variant="labelSmall" style={finalsStyles.muted}>{start.toLocaleDateString('tr-TR', { month: 'short' }).toLocaleUpperCase('tr')}</Text>
                  </View>
                  <View style={finalsStyles.flex}>
                    <Text variant="titleMedium" numberOfLines={1}>{f.dersKodu}</Text>
                    <Text variant="bodyMedium" style={finalsStyles.muted} numberOfLines={1}>{f.dersAdiTR}</Text>
                    <View style={finalsStyles.line}>
                      <Icon source="clock-outline" size={14} /><Text variant="bodySmall">{time(start)}</Text>
                      <Icon source="map-marker-outline" size={14} /><Text variant="bodySmall" numberOfLines={1} style={finalsStyles.flex}>{room(f)}</Text>
                    </View>
                  </View>
                  <Pill tone={finalsToneOf(days)}>{daysLabel(days)}</Pill>
                </Card.Content>
              </Card>
            ))}
          </View>
        )}
      </LoadScroll>
    </View>
  );
}

const finalsStyles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 12, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  date: { width: 56, height: 60, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dateDay: { fontWeight: '700', lineHeight: 30 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  muted: { opacity: 0.7 },
});

// ─── ExamSeatScreen ──────────────────────────────────────────────────────────────────────────────────────
// Hall + seat order from a department's exam hall list (PDF link or the announcement page linking it). By Muhlis Anıl Özkan.
const SEAT_URL = 'seat:url';

export function ExamSeatScreen({ studentNo }: { studentNo?: string }) {
  const [url, setUrl] = useState('');
  const [no, setNo] = useState(studentNo ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<SeatResult[] | null>(null);
  useEffect(() => { AsyncStorage.getItem(SEAT_URL).then((u) => u && setUrl(u)).catch(() => {}); }, []);
  const urlBad = !!url.trim() && !allowedUrl(url);
  const ready = !!allowedUrl(url) && validNo(no) && !busy;

  const search = async () => {
    setBusy(true); setError(null); setResults(null);
    try {
      setResults(await findExamSeat(url.trim(), no.trim()));
      AsyncStorage.setItem(SEAT_URL, url.trim()).catch(() => {});
    } catch (e) { setError(humanError(e)); }
    setBusy(false);
  };
  const found = results?.flatMap((r) => r.seats.map((s) => ({ ...s, url: r.url }))) ?? [];

  return (
    <View style={seatStyles.flex}>
      <Header title="Sınav Salonu" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={seatStyles.body}>
        {error && <Banner visible>{error}</Banner>}
        <TextInput mode="outlined" label="Salon listesi bağlantısı (itu.edu.tr)" value={url} onChangeText={setUrl}
          autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <HelperText type="error" visible={urlBad}>Yalnız https://….itu.edu.tr bağlantıları desteklenir.</HelperText>
        <TextInput mode="outlined" label="Öğrenci numarası" value={no} onChangeText={setNo} keyboardType="number-pad" maxLength={9} />
        <Button mode="contained" icon="magnify" onPress={search} disabled={!ready} loading={busy} style={seatStyles.btn}>Ara</Button>
        {results && !found.length && (
          <Text style={seatStyles.pad}>
            {results.some((r) => r.readable)
              ? 'Numaran bu listede geçmiyor. Başka bir sınavın listesi olabilir.'
              : 'PDF\'in metni okunamadı (taranmış ya da özel yazı tipli olabilir). Listeyi tarayıcıda açıp elle ara.'}
          </Text>
        )}
        {found.map((s, i) => (
          <Card key={i} mode="elevated" style={seatStyles.card}>
            <Card.Title title={s.room || 'Salon belli değil'} subtitle={s.building || undefined}
              left={(p) => <List.Icon {...p} icon="seat-outline" />} />
            <Card.Content>
              <Text variant="titleMedium">{s.order ? `Sıra no: ${s.order}` : 'Sıra no okunamadı'}</Text>
              <Text variant="bodySmall" numberOfLines={1}>{s.url} · sayfa {s.page}</Text>
            </Card.Content>
          </Card>
        ))}
        <Text variant="bodySmall" style={seatStyles.pad}>
          Liste PDF'i bu cihazda taranır, numaran hiçbir yere gönderilmez. Salon ve sıra bilgisi yazı tipine göre hatalı
          çıkabilir; sınavdan önce resmi duyuruyla karşılaştır.
        </Text>
        <BarSpace />
      </ScrollView>
    </View>
  );
}

const seatStyles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 16, gap: 4 },
  btn: { marginTop: 12 },
  card: { marginTop: 12 },
  pad: { paddingVertical: 12 },
});
