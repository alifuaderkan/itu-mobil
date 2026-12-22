import * as DocumentPicker from 'expo-document-picker';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { Appbar, Banner, Button, Card, Chip, Dialog, List, Portal, Searchbar, SegmentedButtons, Text, TextInput, TouchableRipple, useTheme } from 'react-native-paper';
import { KbDialog, Accordion, BarSpace, Header, Hero, LeafletMap, LinkText, ListGroup, LoadScroll, Pill, type LoadMode, type Tone, useLoad, useQuiet, useRun, useTone, WebModal, Placeholder, humanError, RefreshControl } from './ui';
import { fresh, cancelIzin, createIzin, IZIN_TYPES, type Besin, buildings, type DailyMenu, emptyRooms, getYurt, type YurtData, ituLive, page, type ShuttleInfo, type DebtDekont, openDekont, type Table as yurtTable, uploadDekont } from './api';
import { isoDay, izinDay, vehicleFix, buildNet, type CalRow, cleanText, fmtDate, fmtEta, foodIcon, glide, nextStops, parseCalendar, type PickedFile, type RouteData, track, type Tracked, type TrackState } from './logic';
import ringRoute from './ringRoute.json';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

// ─── FoodScreen ──────────────────────────────────────────────────────────────────────────────────────────
const DAYS = 14;
// Counted from now on every use: Android keeps the app in memory for days, a list built once would call yesterday "Bugün".
const dayAt = (i: number) => { const d = new Date(); d.setDate(d.getDate() + i); return d; };
const dayLabel = (d: Date, i: number) => i === 0 ? 'Bugün' : i === 1 ? 'Yarın'
  : d.toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric', month: 'short' });
// "Enerji (kcal)" → ["Enerji", "kcal"]
const unit = (b: Besin) => { const m = /^(.*?)\s*\((.*)\)$/.exec(b.ValueName); return m ? [m[1], m[2]] : [b.ValueName, '']; };
const besinLine = (l: Besin[] | null) => (l ?? []).map((b) => { const [n, u] = unit(b); return `${n} ${b.Amount}${u === 'kcal' ? ' kcal' : u}`; }).join(' · ');

type Food = NonNullable<DailyMenu['FoodList']>[number];
// "Tatlı-Salata-Meyve-İçecek Çeşitleri": you take only ONE of these, so the server's TotalBesinList (sum of all) over-counts.
const isChoice = (f: Food) => /tatlı|salata|meyve|içecek/i.test(f.FoodType ?? '');
const typeLabel = (t: string) => t.replace(/\s*çeşitleri\s*$/i, '');
const num = (s: string) => parseFloat(s.replace(/\./g, '').replace(',', '.')) || 0;
// Per-nutrient sums over the dishes actually on your tray, in the server's "1234,56" format.
function totals(foods: Food[]): Besin[] {
  const sums = new Map<string, number>();
  for (const f of foods) for (const b of f.FoodBesinList ?? []) sums.set(b.ValueName, (sums.get(b.ValueName) ?? 0) + num(b.Amount));
  return [...sums].map(([ValueName, v]) => ({ ValueName, Amount: v.toFixed(2).replace('.', ',') }));
}

export function FoodScreen() {
  const theme = useTheme();
  const [day, setDay] = useState(0);
  // Default to dinner after 14:00, like the cafeteria switches over.
  const [meal, setMeal] = useState<'0' | '1'>(new Date().getHours() >= 14 ? '1' : '0');
  const [vegan, setVegan] = useState(false);
  const [menu, setMenu] = useState<DailyMenu | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (mode?: LoadMode) => {
    if (mode !== 'quiet') setLoading(true);
    setError(null);
    try { setMenu(await fresh(mode === 'force', () => ituLive.getDailyMenu(isoDay(dayAt(day)), (+meal + (vegan ? 2 : 0)) as 0 | 1 | 2 | 3))); }
    catch (e) { setMenu(null); setError(humanError(e)); }
    setLoading(false);
  }, [day, meal, vegan]);

  useEffect(() => { load(); }, [load]);
  useQuiet(load);

  const foods = menu?.FoodList ?? [];
  const choices = foods.filter(isChoice);
  const [pick, setPick] = useState(0);
  useEffect(() => setPick(0), [menu]);
  const tray = [...foods.filter((f) => !isChoice(f)), ...(choices.length ? [choices[Math.min(pick, choices.length - 1)]] : [])];
  const sum = totals(tray);
  return (
    <View style={styles.flex}>
      <Header title="Yemekhane" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.daysRow} contentContainerStyle={styles.days}>
        {Array.from({ length: DAYS }, (_, i) => <Chip key={i} selected={i === day} showSelectedOverlay onPress={() => setDay(i)}>{dayLabel(dayAt(i), i)}</Chip>)}
      </ScrollView>
      <View style={styles.controls}>
        <SegmentedButtons style={styles.flex} value={meal} onValueChange={(v) => setMeal(v as '0' | '1')} buttons={[
          { value: '0', label: 'Öğle', icon: 'weather-sunny' },
          { value: '1', label: 'Akşam', icon: 'weather-night' },
        ]} />
        <Chip selected={vegan} showSelectedOverlay icon="leaf" onPress={() => setVegan(!vegan)}>Vegan</Chip>
      </View>
      <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load('force')} />}>
        {error && <Banner visible actions={[{ label: 'Tekrar dene', onPress: () => load('force') }]}>{error}</Banner>}
        {!!foods.length && (
          <Card style={styles.card} mode="contained"
            theme={{ colors: { surfaceVariant: theme.colors.secondaryContainer, onSurface: theme.colors.onSecondaryContainer } }}>
            <Card.Content>
              <Text variant="labelMedium">Toplam{choices.length > 1 ? ' · seçtiğin tatlı/salata/meyve/içecekle' : ''}</Text>
              <Text variant="headlineMedium">{sum.find((b) => /kcal/.test(b.ValueName))?.Amount ?? '—'} kcal</Text>
              <Text variant="bodySmall">{besinLine(sum.filter((b) => !/kcal/.test(b.ValueName)))}</Text>
              {/* Only one dessert/salad/fruit/drink can be taken: pick it here (rows below only expand). */}
              {choices.length > 1 && (
                <View style={styles.picks}>
                  {choices.map((c, i) => (
                    <Chip key={i} compact selected={i === pick} showSelectedOverlay icon={foodIcon(c.FoodType ?? '', c.FoodName)} onPress={() => setPick(i)}>{c.FoodName}</Chip>
                  ))}
                </View>
              )}
            </Card.Content>
          </Card>
        )}
        <ListGroup>{foods.map((f, i) => {
          const kcal = f.FoodBesinList?.find((b) => /kcal/.test(b.ValueName))?.Amount;
          return (
            <Accordion key={i} title={f.FoodName} description={[typeLabel(f.FoodType ?? ''), kcal && `${kcal} kcal`].filter(Boolean).join(' · ')}
              left={(p) => <List.Icon {...p} icon={foodIcon(f.FoodType ?? '', f.FoodName)} />}
              titleStyle={choices.length > 1 && isChoice(f) && choices[pick] !== f ? styles.unpicked : undefined}>
              <View style={styles.body}>
                <Text variant="bodySmall">{besinLine(f.FoodBesinList)}</Text>
                {!!f.FoodSideEffects?.length && (
                  <View style={styles.chips}>
                    {[...new Set(f.FoodSideEffects.map((a) => a.trim()))].map((a) => <Chip key={a} compact icon="alert-circle-outline">{a}</Chip>)}
                  </View>
                )}
              </View>
            </Accordion>
          );
        })}</ListGroup>
        {!foods.length && !error && (loading ? <View style={styles.pad}><Placeholder lines={3} /></View> : <Text style={styles.pad}>Bu öğün için menü yok.</Text>)}
        <BarSpace />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  daysRow: { flexGrow: 0, flexShrink: 0 },
  days: { gap: 8, paddingHorizontal: 12, paddingTop: 12 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  card: { marginHorizontal: 12, marginBottom: 8 },
  body: { paddingHorizontal: 24, paddingBottom: 16, gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  picks: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  unpicked: { opacity: 0.5 },
  pad: { padding: 24, textAlign: 'center', opacity: 0.7 },
});

// ─── ShuttleScreen ───────────────────────────────────────────────────────────────────────────────────────
// Cells are "06:00", "9:30", "-" (no departure) or free text like "7:30-9:30 arası sürekli ring".
const mins = (t: string) => { const m = /^(\d{1,2}):(\d\d)$/.exec(t.trim()); return m ? +m[1] * 60 + +m[2] : null; };
const range = (t: string) => { const m = /(\d{1,2}:\d\d)\s*-\s*(\d{1,2}:\d\d)/.exec(t); return m ? [mins(m[1])!, mins(m[2])!] : null; };
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
// Index of the next departure (or the running continuous-ring row), -1 if none left today.
export const nextIdx = (cells: string[], now = nowMin()) => cells.findIndex((c) => {
  const r = range(c); if (r) return r[1] >= now;
  const m = mins(c); return m !== null && m >= now;
});

function Column({ title, times }: { title: string; times: string[] }) {
  const i = nextIdx(times);
  const r = i >= 0 ? range(times[i]) : null;
  const running = r && r[0] <= nowMin();
  const later = i >= 0 ? times.slice(i + 1).filter((c) => c !== '-').slice(0, 4) : [];
  return (
    <Card style={shuttleStyles.col} mode="contained">
      <Card.Content>
        <Text variant="labelMedium" numberOfLines={3}>{title}</Text>
        <Text variant={running || r ? 'titleMedium' : 'headlineSmall'} style={shuttleStyles.next}>
          {i < 0 ? '—' : running ? 'Şu an sürekli ring' : times[i]}
        </Text>
        <Text variant="bodySmall">{i < 0 ? 'Bugün sefer kalmadı' : later.length ? `Sonra: ${later.join('  ')}` : ''}</Text>
      </Card.Content>
    </Card>
  );
}

// Full timetable like the official app; past rows dimmed, next row highlighted.
function Table({ info }: { info: ShuttleInfo }) {
  const theme = useTheme();
  const [n1, n2] = [nextIdx(info.Rota1), nextIdx(info.Rota2)];
  const cell = (c: string, i: number, n: number) => (
    <Text style={[shuttleStyles.cell, n >= 0 && i < n && shuttleStyles.past, i === n && { color: theme.colors.primary, fontWeight: '700' }]}>{c}</Text>
  );
  return (
    <View style={[shuttleStyles.table, { borderColor: theme.colors.outlineVariant }]}>
      {info.Rota1.map((c, i) => (
        <View key={i} style={[shuttleStyles.row, { borderColor: theme.colors.outlineVariant }]}>
          {cell(c, i, n1)}{cell(info.Rota2[i] ?? '', i, n2)}
        </View>
      ))}
    </View>
  );
}

// Loop geometry + stops, built once. Route: © OpenStreetMap contributors (ODbL), simplified to 2 m. Snapping by Muhlis Anıl Özkan.
const ringNet = buildNet(ringRoute as RouteData);

export function ShuttleScreen() {
  const theme = useTheme();
  const [who, setWho] = useState<'student' | 'staff'>('student');
  const [view, setView] = useState<'times' | 'map'>('times');
  const times = useLoad(() => ituLive.getShuttleTimes());
  const pos = useLoad(() => ituLive.getShuttlePositions());
  const info: ShuttleInfo | undefined = who === 'student' ? times.data?.StudentShuttleInformation : times.data?.StaffShuttleInformation;
  const vehicles = pos.data?.VehicleList ?? [];

  // Live map: refetch every 10 s while it is open, snap each fix to the loop, glide between fixes (tick every 2 s).
  const mapOpen = view === 'map';
  useEffect(() => { if (!mapOpen) return; const i = setInterval(pos.reload, 10_000); return () => clearInterval(i); }, [mapOpen, pos.reload]);
  const prevRes = useRef(new Map<string, Tracked>());
  const states = useRef(new Map<string, TrackState & { stamp: string }>());
  const snapped = useMemo(() => {
    const out = new Map<string, Tracked>();
    for (const v of vehicles) {
      const prev = states.current.get(v.DeviceNo), stamp = v.LastUpdate, fix = vehicleFix(v);
      if (prev?.stamp === stamp || !fix.t) { if (prev) out.set(v.DeviceNo, prevRes.current.get(v.DeviceNo)!); continue; }
      const r = track(ringNet, prev, fix);
      states.current.set(v.DeviceNo, { ...r.state, stamp }); prevRes.current.set(v.DeviceNo, r.res); out.set(v.DeviceNo, r.res);
    }
    return out;
  }, [pos.data]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!mapOpen) return; const i = setInterval(() => setNow(Date.now()), 2000); return () => clearInterval(i); }, [mapOpen]);
  const pins = useMemo(() => vehicles.map((v) => {
    const r = snapped.get(v.DeviceNo), kind = v.TypeKey === 'staff' ? 'Personel' : 'Öğrenci';
    const [lat, lng] = r ? glide(ringNet, r, now / 1000) : [v.Latitude, v.Longitude];
    const eta = r ? nextStops(ringNet, r, 2).map((e) => `${e.ad} ${fmtEta(e.sn)}`).join(' · ') : '';
    return { lat, lng, title: v.DeviceNo, color: v.TypeKey === 'staff' ? theme.colors.tertiary : theme.colors.primary,
      subtitle: [`${kind} · ${v.Speed} km/s · ${fmtDate(v.LastUpdate)}`, r && !r.matched ? 'Ham konum (rotaya oturmadı)' : '', eta].filter(Boolean).join('\n') };
  }), [snapped, now, theme]);

  return (
    <View style={shuttleStyles.flex}>
      <Header title="Ring" subtitle={`${vehicles.length} araç takipte`}>
        {view === 'map' && <Appbar.Action icon="refresh" onPress={() => pos.reload(true)} disabled={pos.loading} accessibilityLabel="Konumları yenile" />}
      </Header>
      <SegmentedButtons style={shuttleStyles.seg} value={view} onValueChange={(v) => setView(v as 'times' | 'map')} buttons={[
        { value: 'times', label: 'Sefer saatleri', icon: 'clock-outline' }, { value: 'map', label: 'Canlı harita', icon: 'map-marker-radius' }]} />
      {/* The map lives outside the pull-to-refresh scroll: inside it, Android's refresh gesture stole map pans. */}
      {view === 'map' ? (
        <LeafletMap style={shuttleStyles.map} center={[41.1035, 29.0245]} zoom={14} line={(ringRoute as RouteData).hat} pins={pins}
          onOpen={(p) => openInMaps(p.lat, p.lng, p.title)} />
      ) : (
      <>
      <SegmentedButtons style={shuttleStyles.seg} value={who} onValueChange={(v) => setWho(v as 'student' | 'staff')} buttons={[
        { value: 'student', label: 'Öğrenci', icon: 'school-outline' }, { value: 'staff', label: 'Personel', icon: 'briefcase-outline' }]} />
      <LoadScroll state={{ ...times, reload: () => { times.reload(); pos.reload(); } }}>
        {!!info?.AlertStatus && <Banner visible icon="alert">{[info.AlertTitle, info.AlertContent].filter(Boolean).join('\n')}</Banner>}
        {info && (
          <View style={shuttleStyles.cols}>
            <Column title={info.Rota1Title} times={info.Rota1} />
            <Column title={info.Rota2Title} times={info.Rota2} />
          </View>
        )}
        {info && <Table info={info} />}
      </LoadScroll>
      </>
      )}
    </View>
  );
}

const shuttleStyles = StyleSheet.create({
  flex: { flex: 1 },
  seg: { margin: 12 },
  cols: { flexDirection: 'row', gap: 8, paddingHorizontal: 12 },
  col: { flex: 1 },
  next: { marginVertical: 4 },
  map: { flex: 1, marginHorizontal: 12, marginBottom: 12 },
  table: { marginHorizontal: 12, marginBottom: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 },
  row: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  cell: { flex: 1, textAlign: 'center', paddingVertical: 10, paddingHorizontal: 4 },
  past: { opacity: 0.4 },
});

// ─── MapScreen ───────────────────────────────────────────────────────────────────────────────────────────
const AYAZAGA: [number, number] = [41.1042, 29.0228];
export const openInMaps = (lat: number, lng: number, label: string) =>
  Linking.openURL(`geo:${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(label)})`);

export function MapScreen() {
  const state = useLoad(() => ituLive.getMarkerList());
  const [type, setType] = useState<string | null>(null);
  const [view, setView] = useState<'map' | 'list'>('map');
  const markers = useMemo(() => (state.data?.MarkerList ?? []).filter((m) => m.MarkerTypeKey !== 'Kampüs' && (!type || m.MarkerTypeKey === type)), [state.data, type]);

  return (
    <View style={mapStyles.flex}>
      <Header title="Harita" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={mapStyles.row} contentContainerStyle={mapStyles.chips}>
        <Chip selected={!type} showSelectedOverlay onPress={() => setType(null)}>Tümü</Chip>
        {state.data?.MarkerTypeList.map((t) => (
          <Chip key={t.MarkerTypeKey} selected={type === t.MarkerTypeKey} showSelectedOverlay onPress={() => setType(t.MarkerTypeKey)}>{t.MarkerTypeName}</Chip>
        ))}
      </ScrollView>
      <SegmentedButtons style={mapStyles.seg} value={view} onValueChange={(v) => setView(v as 'map' | 'list')} buttons={[
        { value: 'map', label: 'Harita', icon: 'map-outline' }, { value: 'list', label: 'Liste', icon: 'format-list-bulleted' }]} />
      {view === 'map' ? (
        <LeafletMap style={mapStyles.flex} center={AYAZAGA}
          pins={markers.map((m) => ({ lat: m.Latitude, lng: m.Longitude, title: m.MarkerName, subtitle: m.ParentMarkerName }))}
          onOpen={(p) => openInMaps(p.lat, p.lng, p.title)} />
      ) : (
        <LoadScroll state={state} empty={!markers.length && 'Yer yok.'}>
          {markers.map((m, i) => (
            <List.Item key={i} title={m.MarkerName} description={m.ParentMarkerName || m.MarkerDescription}
              left={(p) => <List.Icon {...p} icon="map-marker-outline" />} onPress={() => openInMaps(m.Latitude, m.Longitude, m.MarkerName)} />
          ))}
        </LoadScroll>
      )}
    </View>
  );
}

const mapStyles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexGrow: 0, flexShrink: 0 },
  chips: { gap: 8, paddingHorizontal: 12, paddingTop: 12 },
  seg: { margin: 12 },
});

// ─── RoomsScreen ─────────────────────────────────────────────────────────────────────────────────────────
const KEY = 'rooms:building';
const now = () => new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

// Rooms in a building that no lesson uses right now (itu-helper course schedule). Exams, events and labs aren't in it.
export function RoomsScreen() {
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
    <View style={roomsStyles.flex}>
      <Header title="Boş Sınıflar" subtitle={`Saat ${now()}`} />
      <LoadScroll state={state}>
        <View style={roomsStyles.body}>
          <Card mode="elevated" onPress={() => setPicking(true)}>
            <Card.Title title={b?.name ?? bld ?? 'Bina seç'} subtitle={b ? `${b.code} · dokun ve değiştir` : 'Dokun ve bina seç'} titleNumberOfLines={2}
              left={(p) => <List.Icon {...p} icon="office-building-marker-outline" />} right={(p) => <List.Icon {...p} icon="chevron-down" style={roomsStyles.end} />} />
          </Card>
          {!state.loading && (
            <Hero icon="door-open" title="Şu an boş" value={rows.length} suffix="derslik"
              side={allDay && allDay < rows.length ? { label: 'Bugün dersi bitmiş', value: allDay } : undefined} />
          )}
          <View style={roomsStyles.grid}>
            {rows.map((r) => (
              <Card key={r.room} mode="elevated" style={roomsStyles.tile}>
                <Card.Content style={roomsStyles.tileBody}>
                  <Text variant="titleLarge" style={roomsStyles.room}>{r.room}</Text>
                  <Text variant="labelMedium" style={{ color: tone(r.freeUntil ? 'warn' : 'ok') }}>
                    {r.freeUntil ? `${r.freeUntil}'a kadar` : 'Bugün ders yok'}
                  </Text>
                </Card.Content>
              </Card>
            ))}
          </View>
          {!state.loading && !rows.length && <Text style={roomsStyles.pad}>Bu binada şu an boş derslik bulunamadı ya da bugün ders yok.</Text>}
          <Text variant="bodySmall" style={roomsStyles.note}>Ders programına göre hesaplanır; sınav, etkinlik ve kapalı derslikler bilinmez.</Text>
        </View>
      </LoadScroll>
      <Portal>
        <KbDialog visible={picking} onDismiss={() => setPicking(false)} style={roomsStyles.dialog}>
          <Dialog.Title>Bina seç</Dialog.Title>
          <Dialog.Content><Searchbar placeholder="Ara (EEB, Elektrik…)" value={q} onChangeText={setQ} /></Dialog.Content>
          <Dialog.ScrollArea style={roomsStyles.area}>
            <ScrollView keyboardShouldPersistTaps="handled">
              {shown.map((x) => (
                <TouchableRipple key={x.code} onPress={() => pick(x.code)}>
                  <List.Item title={x.name} description={x.code} titleNumberOfLines={2}
                    titleStyle={x.code === bld ? { color: t.colors.primary, fontWeight: '700' } : undefined} />
                </TouchableRipple>
              ))}
            </ScrollView>
          </Dialog.ScrollArea>
        </KbDialog>
      </Portal>
    </View>
  );
}

const roomsStyles = StyleSheet.create({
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

// ─── PharmacyScreen ──────────────────────────────────────────────────────────────────────────────────────
// shortcut: field names (EczaneAdi, Adres, Tel/Phone, Latitude) come from the official bundle; the list was empty when probed.
export function PharmacyScreen() {
  const state = useLoad(() => ituLive.getPharmacies());
  const list = state.data?.NobetciEczaneList ?? [];
  return (
    <View style={pharmacyStyles.flex}>
      <Header title="Nöbetçi Eczaneler" />
      <LoadScroll state={state} empty={!list.length && 'Şu an listelenen nöbetçi eczane yok.'}>
        {list.map((e, i) => {
          const phone = e.Tel ?? e.Phone ?? e.Telefon;
          return (
            <List.Item key={i} title={e.EczaneAdi ?? e.Eczane} description={[e.Ilce, e.Adres].filter(Boolean).join(' · ')} descriptionNumberOfLines={3}
              left={(p) => <List.Icon {...p} icon="medical-bag" />}
              right={(p) => phone ? <List.Icon {...p} icon="phone" /> : null}
              onPress={() => phone ? Linking.openURL(`tel:${String(phone).replace(/[^\d+]/g, '')}`)
                : e.Latitude && openInMaps(+e.Latitude, +e.Longitude, e.EczaneAdi)} />
          );
        })}
      </LoadScroll>
    </View>
  );
}

const pharmacyStyles = StyleSheet.create({ flex: { flex: 1 } });

// ─── EmergencyScreen ─────────────────────────────────────────────────────────────────────────────────────
const GROUPS = ['Security', 'Medical', 'ISG'];
const tel = (n: string) => Linking.openURL(`tel:${n.replace(/[^\d+]/g, '')}`);

// Read-only: the official app's panic-button calls (PanicAlert…) are deliberately not wired up.
export function EmergencyScreen() {
  const state = useLoad(() => ituLive.getAlertPhones());
  const d = state.data;
  return (
    <View style={emergencyStyles.flex}>
      <Header title="Acil Durum" />
      <LoadScroll state={state}>
        {d && (
          <Card style={emergencyStyles.card} mode="contained"><Card.Content><Text variant="titleMedium">{d.AlertSituation}</Text></Card.Content></Card>
        )}
        {d && GROUPS.map((g) => (
          <ListGroup key={g} title={d[`${g}AlertPhoneNumberHeader`]}>
            {(d[`${g}AlertPhoneNumberList`] ?? []).map((p: { PhoneNumber: string }) => (
              <List.Item key={p.PhoneNumber} title={p.PhoneNumber} left={(x) => <List.Icon {...x} icon="phone" />} onPress={() => tel(p.PhoneNumber)} />
            ))}
          </ListGroup>
        ))}
        <ListGroup title="Genel">
          <List.Item key="112" title="112 Acil Çağrı" left={(x) => <List.Icon {...x} icon="ambulance" />} onPress={() => tel('112')} />
        </ListGroup>
      </LoadScroll>
    </View>
  );
}

const emergencyStyles = StyleSheet.create({ flex: { flex: 1 }, card: { margin: 16, borderRadius: 16 } });

// ─── DirectoryScreen ─────────────────────────────────────────────────────────────────────────────────────
// shortcut: PersonList item fields are guessed from the official bundle (FullName, Email, PrimaryIdentityTypeName); probe to pin them.
export function DirectoryScreen() {
  const [q, setQ] = useState('');
  const [people, setPeople] = useState<Record<string, any>[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const search = async () => {
    if (q.trim().length < 3) return;
    setError(null); setPeople(null); setBusy(true);
    try { setPeople((await ituLive.searchPerson(q.trim())).PersonList ?? []); } catch (e) { setError(humanError(e)); setPeople([]); }
    setBusy(false);
  };
  return (
    <View style={directoryStyles.flex}>
      <Header title="Rehber" />
      <Searchbar style={directoryStyles.search} placeholder="Ad soyad (en az 3 harf)" value={q} onChangeText={setQ} onSubmitEditing={search}
        loading={busy} returnKeyType="search" />
      <ScrollView>
        {error && <Banner visible actions={[{ label: 'Tekrar dene', onPress: search }]}>{error}</Banner>}
        {!!people?.length && <ListGroup>
        {people.map((p, i) => (
          <List.Item key={i} title={p.FullName ?? `${p.Name ?? ''} ${p.Surname ?? ''}`}
            description={[p.PrimaryIdentityTypeName, p.UnitName ?? p.Unit, p.Email].filter(Boolean).join(' · ')} descriptionNumberOfLines={3}
            left={(x) => <List.Icon {...x} icon="account-outline" />}
            onPress={() => p.Email && Linking.openURL(`mailto:${p.Email}`)} />
        ))}
        </ListGroup>}
        {people && !people.length && !error && <Text style={directoryStyles.pad}>Kimse bulunamadı.</Text>}
        {busy ? <View style={directoryStyles.pad}><Placeholder lines={3} /></View>
          : !people && !error && <Text style={directoryStyles.pad}>Personel ve öğretim üyelerini adıyla ara.</Text>}
        <BarSpace />
      </ScrollView>
    </View>
  );
}

const directoryStyles = StyleSheet.create({ flex: { flex: 1 }, search: { margin: 12 }, pad: { padding: 24, textAlign: 'center', opacity: 0.7 } });

// ─── LinksScreen ─────────────────────────────────────────────────────────────────────────────────────────
// Web services the official app opens in a WebView; we hand them to the browser.
const LINKS: [string, string, string][] = [
  ['OBS (SİS)', 'https://obs.itu.edu.tr/ogrenci/', 'school-outline'],
  ['Ninova (web)', 'https://ninova.itu.edu.tr/Kampus1', 'book-open-outline'],
  ['Webmail', 'https://webmail.itu.edu.tr/', 'email-outline'],
  ['Kütüphane', 'https://kutuphane.itu.edu.tr/m/', 'library'],
  ['Etkinlikler', 'https://etkinlik.itu.edu.tr/public/embed/etkinlikler.aspx', 'calendar-star'],
  ['Akademik Kadro', 'https://akademi.itu.edu.tr/', 'account-tie-outline'],
  ['BİDB', 'https://bidb.itu.edu.tr/', 'server-network'],
  ['Mezunlar', 'https://mezun.itu.edu.tr/', 'account-school-outline'],
  ['Aday Öğrenci', 'https://tanitim.itu.edu.tr/', 'account-plus-outline'],
  ['İTÜ 250. Yıl', 'https://250yil.itu.edu.tr/', 'party-popper'],
  ['İTÜ Web Sitesi', 'https://www.itu.edu.tr/', 'web'],
];

export function LinksScreen() {
  return (
    <View style={linksStyles.flex}>
      <Header title="Bağlantılar" />
      <ScrollView>
        <ListGroup>
        {LINKS.map(([t, url, icon]) => (
          <List.Item key={url} title={t} description={url.replace(/^https:\/\//, '').replace(/\/$/, '')}
            left={(p) => <List.Icon {...p} icon={icon} />} right={(p) => <List.Icon {...p} icon="open-in-new" />}
            onPress={() => Linking.openURL(url)} />
        ))}
        </ListGroup>
        <BarSpace />
      </ScrollView>
    </View>
  );
}

const linksStyles = StyleSheet.create({ flex: { flex: 1 } });

// ─── CalendarScreen ──────────────────────────────────────────────────────────────────────────────────────
const URL = 'https://www.takvim.sis.itu.edu.tr/AkademikTakvim/TR/akademik-takvim/AkademikTakvimTablo.php';

// "12 gün kaldı" → 12, "Devam ediyor. Bitmesine 3 gün" → 'now', past → null.
export const daysLeft = (r: CalRow): number | 'now' | null => (r.past ? null : /^Devam/.test(r.left) ? 'now' : +(/(\d+) gün kaldı/.exec(r.left)?.[1] ?? NaN) || 0);
const label = (d: number | 'now' | null, r: CalRow) => (d === 'now' ? 'Sürüyor' : d === null ? r.left.replace(/ gün geçti/, ' gün önce') : d === 0 ? 'Bugün' : `${d} gün`);
const toneOf = (d: number | 'now' | null): Tone => (d === null ? 'muted' : d === 'now' ? 'ok' : d <= 3 ? 'bad' : d <= 14 ? 'warn' : 'info');
const shortTitle = (s: string) => s.replace(/^\d{4}-\d{4} Eğitim - Öğretim Yılı /, '').replace(/ Akademik Takvimi$| Takvimi$/, '');

// Public academic calendar (no login). Next date up top; each calendar is an accordion, past rows hidden unless toggled.
export const fetchCalendar = async () => parseCalendar(await (await page(URL)).res.text());

export function CalendarScreen() {
  const state = useLoad(fetchCalendar);
  const [past, setPast] = useState(false);
  const [open, setOpen] = useState<number | null>(0);
  const t = useTheme();
  const cals = state.data ?? [];
  const next = cals[0]?.rows.find((r) => !r.past);
  const nd = next ? daysLeft(next) : null;

  return (
    <View style={calendarStyles.flex}>
      <Header title="Akademik Takvim" subtitle={cals[0]?.title.match(/^\d{4}-\d{4}/)?.[0]}>
        <Appbar.Action icon={past ? 'history' : 'calendar-arrow-right'} onPress={() => setPast((p) => !p)}
          accessibilityLabel={past ? 'Geçmiş tarihleri gizle' : 'Geçmiş tarihleri göster'} />
      </Header>
      <LoadScroll state={state} empty={!cals.length && 'Takvim bulunamadı.'}>
        <View style={calendarStyles.body}>
          {next && (
            <Hero icon="calendar-star" title="Sıradaki tarih" value={nd === 'now' ? 'Şimdi' : nd === 0 ? 'Bugün' : String(nd)}
              suffix={typeof nd === 'number' && nd > 0 ? 'gün' : undefined}>
              <Text variant="titleMedium" style={{ color: t.colors.onSecondaryContainer }}>{next.event}</Text>
              <Text variant="bodyMedium" style={{ color: t.colors.onSecondaryContainer, opacity: 0.8 }}>{next.date}</Text>
            </Hero>
          )}
          {cals.map((c, i) => {
            const rows = past ? c.rows : c.rows.filter((r) => !r.past);
            return (
              <Card key={i} mode="elevated" style={calendarStyles.clip}>
                <Accordion title={shortTitle(c.title)} titleNumberOfLines={2} expanded={open === i} onPress={() => setOpen(open === i ? null : i)}
                  description={`${rows.length} tarih`} left={(p) => <List.Icon {...p} icon={i === 0 ? 'school-outline' : 'calendar-month-outline'} />}
                  style={calendarStyles.acc} theme={{ colors: { background: 'transparent' } }}>
                  {rows.map((r, j) => {
                    const d = daysLeft(r);
                    const showSection = r.section && r.section !== rows[j - 1]?.section;
                    return (
                      <View key={j}>
                        {showSection && <List.Subheader>{r.section}</List.Subheader>}
                        <List.Item title={r.event} titleNumberOfLines={4} description={r.date} style={[calendarStyles.item, r.past && calendarStyles.dim]}
                          right={() => <View style={calendarStyles.pill}><Pill tone={toneOf(d)}>{label(d, r)}</Pill></View>} />
                      </View>
                    );
                  })}
                  {!rows.length && <Text style={calendarStyles.pad}>Yaklaşan tarih yok.</Text>}
                </Accordion>
              </Card>
            );
          })}
        </View>
      </LoadScroll>
    </View>
  );
}

const calendarStyles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 12, gap: 12 },
  clip: { overflow: 'hidden' },
  acc: { backgroundColor: 'transparent' },
  item: { paddingRight: 16 },
  pill: { justifyContent: 'center', marginLeft: 8 },
  dim: { opacity: 0.5 },
  pad: { padding: 16, textAlign: 'center', opacity: 0.7 },
});

// ─── RadioScreen ─────────────────────────────────────────────────────────────────────────────────────────
// ITU Radio, as in the official app: stream ports and the now-playing page (one <h1> per channel: <p>artist</p><p>title</p>).
// shortcut: cleartext HTTP; a standalone build needs usesCleartextTraffic (expo-build-properties); Expo Go already allows it.
const CHANNELS = [
  { name: 'Klasik', url: 'http://160.75.86.29:8097/', h1: 0 },
  { name: 'Jazz & Blues', url: 'http://160.75.86.29:8090/', h1: 1 },
  { name: 'Rock', url: 'http://160.75.86.29:8095/', h1: 2 },
];
const TRACK_URL = 'http://eskiweb.radyo.itu.edu.tr/mobil.php';

const strip = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim();
export function parseTracks(html: string) {
  return [...html.matchAll(/<h1>([\s\S]*?)<\/h1>/g)].map(([, b]) => {
    const [artist = '', title = ''] = [...b.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => strip(m[1]));
    return [artist, title.replace(/^-\s*/, '')].filter(Boolean).join(' — ');
  });
}

export function RadioScreen() {
  const [current, setCurrent] = useState<string | null>(null);
  // One stable player; switching channels swaps its source (a source-bound player would be recreated and the play() call lost).
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [stuck, setStuck] = useState(false);
  const [tracks, setTracks] = useState<string[]>([]);

  useEffect(() => {
    const load = () => fetch(TRACK_URL).then((r) => r.text()).then((h) => setTracks(parseTracks(h)), () => {});
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    setStuck(false);
    if (!current) return;
    const t = setTimeout(() => setStuck(true), 15000);
    return () => clearTimeout(t);
  }, [current]);

  const toggle = (url: string) => {
    if (current === url) { player.pause(); setCurrent(null); return; }
    player.replace(url); player.play(); setCurrent(url);
  };

  return (
    <View style={radioStyles.flex}>
      <Header title="İTÜ Radyo" />
      <ListGroup title="Kanallar">
      {CHANNELS.map((c) => {
        const on = current === c.url;
        const state = on ? (status.playing ? 'Çalıyor' : stuck ? 'Bağlanılamadı — yayın sunucusu yanıt vermiyor' : 'Bağlanıyor…') : '';
        return (
          <List.Item key={c.url} title={c.name} description={[tracks[c.h1], state].filter(Boolean).join('\n')} descriptionNumberOfLines={3}
            left={(p) => <List.Icon {...p} icon={on ? 'stop-circle' : 'play-circle-outline'} />}
            onPress={() => toggle(c.url)} accessibilityLabel={`${c.name}, ${on ? 'durdur' : 'çal'}`} accessibilityState={{ selected: on }} />
        );
      })}
      </ListGroup>
      <Text style={radioStyles.note}>Yayınlar İTÜ sunucusundan geliyor.</Text>
    </View>
  );
}

const radioStyles = StyleSheet.create({ flex: { flex: 1 }, note: { padding: 16, opacity: 0.6 } });

// ─── HelpScreen ──────────────────────────────────────────────────────────────────────────────────────────
// İTÜ Yardım FAQ (~640 entries). Ticket submission is left to the web (outward action).
export function HelpScreen() {
  const state = useLoad(() => ituLive.getFaq());
  const [q, setQ] = useState('');
  const [ticket, setTicket] = useState(false);
  // List.Accordion paints theme.colors.background behind itself (not overridable by style); match the ListGroup tone.
  const t = useTheme();
  const rowTheme = useMemo(() => ({ colors: { background: t.colors.elevation.level1 } }), [t]);
  const hits = useMemo(() => {
    const k = q.trim().toLocaleLowerCase('tr');
    const all = state.data?.FAQList ?? [];
    return (k ? all.filter((f) => `${f.DraftTitle} ${f.BirimAdi}`.toLocaleLowerCase('tr').includes(k)) : all).slice(0, 100);
  }, [q, state.data]);
  return (
    <View style={helpStyles.flex}>
      <Header title="Yardım" subtitle="Sık sorulan sorular" />
      <Searchbar style={helpStyles.search} placeholder="Ara (ör. şifre, eduroam)" value={q} onChangeText={setQ} />
      {/* Ticket submission stays on İTÜ's own site: the app only opens it. */}
      <Button icon="lifebuoy" mode="contained-tonal" style={helpStyles.ticket} onPress={() => setTicket(true)}>Yardım bileti aç</Button>
      <WebModal title="Yardım bileti" source={ticket ? { uri: 'https://yardim.itu.edu.tr/' } : null} onClose={() => setTicket(false)} />
      <LoadScroll state={state} empty={!hits.length && 'Sonuç yok.'}>
        {!!hits.length && <ListGroup>
        {hits.map((f) => (
          <Accordion key={f.ObjectId} theme={rowTheme} title={f.DraftTitle} titleNumberOfLines={2} description={f.BirimAdi}>
            <LinkText style={helpStyles.body}>{cleanText(f.DraftText.replace(/<[^>]+>/g, ''))}</LinkText>
          </Accordion>
        ))}
        </ListGroup>}
      </LoadScroll>
    </View>
  );
}

const helpStyles = StyleSheet.create({ flex: { flex: 1 }, search: { margin: 12, marginBottom: 8 }, ticket: { marginHorizontal: 12, marginBottom: 8 }, body: { paddingHorizontal: 24, paddingBottom: 16, lineHeight: 20 } });

// ─── YurtScreen ──────────────────────────────────────────────────────────────────────────────────────────
// Columns that are just action links on the web page (no value to show here).
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const SKIP = new Set(['Dekont Yükleme', 'Detay', '']); // '' = the portal's action column (its button text, e.g. "İzin Talebini Geri Çek")
// Columns shown in a card's head instead of the label/value rows below it.
const HEAD = new Set(['Açıklama', 'Durum', 'Kalan', 'Borç']);
const statusTone = (v: string): Tone => /ödenmedi|red|iptal|onaylanmad/i.test(v) ? 'bad' : /ödendi|onaylan|kabul/i.test(v) ? 'ok' : /bekle|oluştur/i.test(v) ? 'warn' : 'info';

// Card head: what it is (Açıklama), how much is left (Kalan, else Borç), its status and dekont state as tone pills.
function YurtHead({ cols, row, dk }: { cols: (readonly [string, number])[]; row: string[]; dk?: DebtDekont }) {
  const get = (h: string) => { const c = cols.find(([x]) => x === h); return c ? row[c[1]] : ''; };
  const what = get('Açıklama'), money = get('Kalan') || get('Borç'), status = get('Durum');
  if (!what && !money && !status) return null;
  return (
    <View style={yurtStyles.head}>
      {!!what && <Text variant="titleMedium" style={yurtStyles.what}>{what}</Text>}
      <View style={yurtStyles.headRow}>
        {!!money && <Text variant="headlineSmall" style={yurtStyles.money}>{money}</Text>}
        <View style={yurtStyles.pills}>
          {!!status && <Pill style={yurtStyles.end} tone={statusTone(status)}>{status}</Pill>}
          {dk && (dk.doc || dk.field) && <Pill style={yurtStyles.end} tone={dk.doc ? 'ok' : 'warn'}>{dk.doc ? 'Dekont yüklü' : 'Dekont yok'}</Pill>}
        </View>
      </View>
    </View>
  );
}

function Section({ title, table, dekont, onUpload, onView, onCancel, show }: { title: string; table: yurtTable | null; dekont?: DebtDekont[]; onUpload?: (key: string, row: string[]) => void; onView?: (doc: string) => void; onCancel?: (id: string, row: string[]) => void; show?: (ri: number) => boolean }) {
  if (!table?.rows.some((_, ri) => show?.(ri) ?? true)) return null;
  const cols = table.headers.map((h, i) => [h, i] as const).filter(([h]) => !SKIP.has(h));
  return (
    <View>
      <List.Subheader>{title}</List.Subheader>
      {table.rows.map((row, ri) => {
        if (show && !show(ri)) return null;
        const dk = dekont?.[ri];
        const pending = onCancel && /cancelVacationDemand\('(\d+)'/.exec(table.raw[ri])?.[1];
        return (
          <Card key={ri} style={yurtStyles.card} mode="contained">
            <Card.Content style={yurtStyles.body}>
              <YurtHead cols={cols} row={row} dk={dk} />
              {cols.filter(([h]) => !HEAD.has(h)).map(([h, i]) => row[i] ? (
                <View key={h} style={yurtStyles.kv}>
                  <Text variant="bodyMedium" style={yurtStyles.label}>{h}</Text>
                  <Text variant="bodyMedium" style={yurtStyles.value}>{row[i]}</Text>
                </View>
              ) : null)}
            </Card.Content>
            {onUpload && dk?.field && !dk.doc && (
              <Card.Actions><Button icon="file-upload-outline" onPress={() => onUpload(dk.key, cols.map(([, i]) => row[i]))}>Dekont yükle</Button></Card.Actions>
            )}
            {pending && (
              <Card.Actions><Button icon="calendar-remove" onPress={() => onCancel!(pending, row)}>Talebi geri çek</Button></Card.Actions>
            )}
            {onView && dk?.doc && (
              <Card.Actions><Button icon="file-eye-outline" onPress={() => onView(dk.doc!)}>Dekontu gör</Button></Card.Actions>
            )}
          </Card>
        );
      })}
    </View>
  );
}

// "İzin Talebi Oluştur": type, dates (d.M.yyyy, today by default), description; Raporlu needs a file, İdari İzin may add one.
// `shared` = a file that came from another app: only the types that take a file are offered.
export function IzinDialog({ shared, onClose, onSend }: { shared?: PickedFile; onClose: () => void; onSend: (r: Parameters<typeof createIzin>[1]) => void }) {
  const n = new Date(), today = `${n.getDate()}.${String(n.getMonth() + 1).padStart(2, '0')}.${n.getFullYear()}`;
  const [type, setType] = useState(shared ? '3' : '2'), [desc, setDesc] = useState(''), [start, setStart] = useState(today), [end, setEnd] = useState(today);
  const [file, setFile] = useState<PickedFile | null>(shared ?? null);
  const okDate = (s: string) => !isNaN(izinDay(s));
  const ok = okDate(start) && okDate(end) && izinDay(end) >= izinDay(start) && desc.trim() && (type !== '3' || file);
  return (
    <KbDialog visible onDismiss={onClose}>
      <Dialog.Title>İzin talebi oluştur</Dialog.Title>
      <Dialog.ScrollArea><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={yurtStyles.form}>
        <View style={yurtStyles.chips}>{IZIN_TYPES.filter(([v]) => !shared || v === '3' || v === '5').map(([v, l]) => <Chip key={v} selected={type === v} onPress={() => setType(v)}>{l}</Chip>)}</View>
        <TextInput mode="outlined" label="Başlangıç (GG.AA.YYYY)" value={start} onChangeText={setStart} error={!okDate(start)} />
        <TextInput mode="outlined" label="Bitiş (GG.AA.YYYY)" value={end} onChangeText={setEnd} error={!okDate(end) || izinDay(end) < izinDay(start)} />
        <TextInput mode="outlined" label="Açıklama (neden ve kalacağın adres)" value={desc} onChangeText={setDesc} multiline numberOfLines={4} />
        {(type === '3' || type === '5') && (
          <Button icon="paperclip" mode="outlined" onPress={async () => {
            const p = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf'], copyToCacheDirectory: true });
            if (!p.canceled) setFile(p.assets[0]);
          }}>{file?.name ?? (type === '3' ? 'Rapor yükle (zorunlu)' : 'Belge yükle (isteğe bağlı)')}</Button>
        )}
      </ScrollView></Dialog.ScrollArea>
      <Dialog.Actions>
        <Button onPress={onClose}>Vazgeç</Button>
        <Button disabled={!ok} onPress={() => onSend({ type, desc: desc.trim(), start, end, file: type === '2' || type === '4' ? undefined : file ?? undefined })}>Gönder</Button>
      </Dialog.Actions>
    </KbDialog>
  );
}

// Debts still without a dekont: this month's first, then the newest (İşlem Tarihi dd.mm.yyyy).
export function openDebts(d: YurtData | null) {
  const t = d?.borclar, di = t?.headers.indexOf('İşlem Tarihi') ?? -1;
  if (!t || di < 0) return [];
  const now = new Date(), cur = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return t.rows.map((row, i) => ({ row, k: d!.borcDekont[i], ym: row[di].split('.').reverse().slice(0, 2).join('-') })).filter((x) => x.k?.field && !x.k.doc)
    .sort((a, b) => +(b.ym === cur) - +(a.ym === cur) || b.ym.localeCompare(a.ym))
    .map((x) => ({ key: x.k.key, row: x.row.filter((_, i) => !SKIP.has(t.headers[i])), ay: AYLAR[+x.ym.slice(5) - 1] }));
}

// Ask, then send. The portal takes one dekont per debt and it can't be replaced, so confirm which debt it goes to.
export const confirmDekont = (row: string[], f: PickedFile, send: () => void) =>
  Alert.alert('Dekont yükle', `${f.name}\n\n${row.filter(Boolean).join(' · ')}\n\nHer borca tek dekont yüklenebilir, sonradan değiştirilemez.`, [
    { text: 'Vazgeç', style: 'cancel' }, { text: 'Yükle', onPress: send },
  ]);

export function YurtScreen() {
  const y = useLoad(() => getYurt());
  const { run, snackbar } = useRun();
  const [izin, setIzin] = useState(false), [more, setMore] = useState(false);
  const d = y.data;
  const pending = (i: number) => /cancelVacationDemand\(/.test(d?.izinTalepleri?.raw[i] ?? '');
  const uploaded = (i: number) => !!d?.borcDekont[i]?.doc;
  const view = (doc: string) => run('Dekont', () => openDekont(doc), 'açılıyor…');
  const cancel = (id: string, row: string[]) => Alert.alert('Talebi geri çek', row.filter(Boolean).join(' · '), [
    { text: 'Vazgeç', style: 'cancel' },
    { text: 'Geri çek', style: 'destructive', onPress: () => run('İzin talebi', () => cancelIzin(d!.poolId!, id).finally(() => y.reload(true)), 'geri çekiliyor…', 'Talep geri çekildi ✓') },
  ]);
  const target = openDebts(d)[0]; // what the top button uploads for
  const empty = d && !d.borclar?.rows.length && !d.dekontlar?.rows.length && !d.izinler?.rows.length && !d.izinTalepleri?.rows.length;
  const upload = async (key: string, row: string[]) => {
    const pick = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf'], copyToCacheDirectory: true });
    if (pick.canceled) return;
    const f = pick.assets[0];
    confirmDekont(row, f, () => run(f.name, () => uploadDekont(key, f).finally(() => y.reload(true)), 'yükleniyor…', 'Dekont yüklendi ✓'));
  };
  return (
    <View style={yurtStyles.flex}>
      <Header title="Yurt" />
      <LoadScroll state={y} empty={empty ? 'Yurt kaydı bulunamadı.' : false}>
        <View style={yurtStyles.top}>
          {d?.poolId && <Button style={yurtStyles.flex} icon="calendar-plus" mode="contained" onPress={() => setIzin(true)}>İzin talebi oluştur</Button>}
          {target ? (
            <Button style={yurtStyles.flex} icon="file-upload-outline" mode="contained-tonal" onPress={() => upload(target.key, target.row)}>{target.ay} dekontunu yükle</Button>
          ) : !!d?.borclar?.rows.length && (
            <Button style={yurtStyles.flex} icon="check" mode="contained-tonal" disabled>Dekontlar yüklü</Button>
          )}
        </View>
        <Section title="Geri çekilebilir izin talepleri" table={d?.izinTalepleri ?? null} onCancel={cancel} show={pending} />
        <Section title="Yüklenen dekontlar" table={d?.borclar ?? null} dekont={d?.borcDekont} onView={view} show={uploaded} />
        {more && (
          <>
            <Section title="Dekont bekleyen borçlar" table={d?.borclar ?? null} dekont={d?.borcDekont} onUpload={upload} show={(i) => !uploaded(i)} />
            <Section title="İşlenmiş Dekontlar" table={d?.islenmis ?? null} />
            <Section title="Onay Bekleyen Dekontlar" table={d?.dekontlar ?? null} />
            {/* The portal's own warning: dekonts are approved by hand and can sit "Ödenmedi" for a while. */}
            {!!(d?.borclar?.rows.length || d?.dekontlar?.rows.length) && (
              <Text variant="bodySmall" style={yurtStyles.note}>Borç ve dekont bilgileri sisteme geç aktarılabilir. Dekontun onaylanana kadar borç "Ödenmedi" görünür; sorun varsa Yurt Müdürlüğü ile görüş.</Text>
            )}
            <Section title="İzinler" table={d?.izinler ?? null} />
            <Section title="Diğer izin talepleri" table={d?.izinTalepleri ?? null} show={(i) => !pending(i)} />
          </>
        )}
        {!!d && <Button style={yurtStyles.card} icon={more ? 'chevron-up' : 'chevron-down'} onPress={() => setMore(!more)}>{more ? 'Daha az göster' : 'Daha fazla göster'}</Button>}
      </LoadScroll>
      {izin && d?.poolId && (
        <Portal><IzinDialog onClose={() => setIzin(false)} onSend={(r) => {
          setIzin(false);
          run('İzin talebi', () => createIzin(d.poolId!, r).finally(() => y.reload(true)), 'gönderiliyor…', 'Talep gönderildi ✓');
        }} /></Portal>
      )}
      {snackbar}
    </View>
  );
}

const yurtStyles = StyleSheet.create({
  flex: { flex: 1 },
  card: { marginHorizontal: 12, marginBottom: 8 },
  label: { opacity: 0.65, flexShrink: 0 },
  value: { flex: 1, textAlign: 'right' },
  kv: { flexDirection: 'row', gap: 16, paddingVertical: 2 },
  body: { gap: 4 },
  head: { gap: 6, marginBottom: 6 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  what: { fontWeight: '700' },
  money: { fontWeight: '800', fontVariant: ['tabular-nums'] },
  pills: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' },
  end: { alignSelf: 'auto' },
  top: { flexDirection: 'row', gap: 8, marginHorizontal: 12, marginVertical: 8 },
  note: { marginHorizontal: 16, marginVertical: 8, opacity: 0.7 },
  form: { gap: 10, paddingVertical: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
