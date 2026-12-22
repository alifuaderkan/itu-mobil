import { type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { Alert, BackHandler, Dimensions, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Avatar, Banner, Button, Card, Dialog, HelperText, Icon, IconButton, List, Portal, Text, TextInput, useTheme } from 'react-native-paper';
import type { WebViewProps } from 'react-native-webview';
import { fresh, getYurt, ituLive, kartView, KK, type LoginSession, NO_COOKIE_MODAL, type Odev, topUpRequest } from './api';
import { isoDay, fmtDate, foodIcon, todayLessons, type Kart, parseDate, parseTL } from './logic';
import { KbDialog, BarSpace, DrawerCtx, Header, humanError, Kitty, ListGroup, LoadScroll, type LoadMode, Offline, Placeholder, Roll, useHue, useLoad, useQuiet, WebModal, RefreshControl, Pressable } from './ui';
import { byKey, MODULES } from './app';
import { daysLabel, fetchKepler, fetchAttendance, fetchFinals, pct, room, time } from './kepler';
import { daysLeft, fetchCalendar, nextIdx } from './campus';
import { useSettings } from './settings';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ─── KartCard ────────────────────────────────────────────────────────────────────────────────────────────
const QUICK = [50, 100, 200];
// Site labels → readable Turkish; unknown rows fall back to the site's own label.
const LABELS: Record<string, string> = { 'YEMEKHANE BAKİYE': 'Yemekhane bakiyesi', 'BAKİYE BEKLEYEN': 'Bekleyen bakiye' };
const label = (k: string) => LABELS[k] ?? k.toLocaleLowerCase('tr');

// Kampüs Kart balance + "Para yükle" (amount → confirm → Akbank 3D page in a WebView).
export function KartCard() {
  const [kart, setKart] = useState<Kart | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [web, setWeb] = useState<WebViewProps['source'] | null>(null);
  const [sawBank, setSawBank] = useState(false);

  const load = useCallback((mode?: LoadMode) => { setError(null); fresh(mode === 'force', kartView).then(setKart, (e) => setError(humanError(e))); }, []);
  useEffect(() => { load(); }, [load]);
  useQuiet(load); // newer balance found in the background: the digits roll

  const tl = parseTL(amount);
  const start = async () => {
    setBusy(true); setError(null);
    try { setWeb(await topUpRequest(tl)); setSawBank(false); setAsking(false); }
    catch (e) { setError(humanError(e)); }
    setBusy(false);
  };
  // Money leaves the account: always an explicit second yes before the payment page opens.
  const confirm = () => Alert.alert('Yüklemeyi onayla',
    `Kampüs Kart'a ${tl.toFixed(2).replace('.', ',')} ₺ yüklenecek. Akbank'ın ödeme sayfasına geçilsin mi?`,
    [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Onayla', onPress: start }]);
  const [main, ...rest] = kart?.rows ?? [];
  const { colors: c, dark } = useTheme();
  // Light: solid brand block. Dark: the container tone, so it doesn't glare.
  const bg = dark ? c.primaryContainer : c.primary, fg = dark ? c.onPrimaryContainer : c.onPrimary;
  const on = { color: fg };
  const shown = rest.filter(([, v]) => !/^0[,.]00\b/.test(v)); // hide "Bekleyen bakiye: 0,00 ₺"

  return (
    // Expressive hero tile: brand-primary block with one squared-off corner.
    <Card mode="contained" style={[styles.card, { backgroundColor: bg }]}>
      <Card.Content style={styles.content}>
        <View style={styles.row}>
          <List.Icon color={fg} icon="credit-card-outline" />
          <Text variant="labelLarge" style={[on, styles.dim, styles.flex]} numberOfLines={1}>
            {main ? label(main[0]) : 'Kampüs Kart'}{kart?.cardNo ? ` · ${kart.cardNo}` : ''}
          </Text>
        </View>
        <View style={styles.row}>
          <View style={styles.flex}>
            {kart ? <Roll variant="displaySmall" style={[on, styles.big]}>{main?.[1] ?? '—'}</Roll>
              : error ? <Text style={on}>{error}</Text> : <Placeholder lines={1} color={fg} />}
          </View>
          {!kart && !!error ? <Button textColor={fg} onPress={() => load()}>Tekrar dene</Button>
            : <Button mode="contained" icon="plus" buttonColor={dark ? c.primary : c.primaryContainer} textColor={dark ? c.onPrimary : c.onPrimaryContainer}
                disabled={!kart} onPress={() => setAsking(true)}>Yükle</Button>}
        </View>
        {shown.map(([k, v]) => <Text key={k} variant="bodySmall" style={[on, styles.dim]}>{label(k)}: {v}</Text>)}
        {!!error && kart && <HelperText type="error">{error}</HelperText>}
      </Card.Content>

      <Portal>
        <KbDialog visible={asking} onDismiss={() => setAsking(false)}>
          <Dialog.Title>Yemekhane karta para yükle</Dialog.Title>
          <Dialog.Content>
            <View style={styles.quick}>{QUICK.map((q) => <Button key={q} mode="outlined" compact onPress={() => setAmount(String(q))}>{q} ₺</Button>)}</View>
            <TextInput mode="outlined" label="Tutar" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} right={<TextInput.Affix text="₺" />} />
            {!!amount.trim() && !(tl > 0) && <HelperText type="error">Tutarı 150 ya da 150,50 gibi yaz</HelperText>}
            <HelperText type="info">Akbank'ın güvenli ödeme sayfası açılacak; kart bilgilerin uygulamadan geçmez.</HelperText>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setAsking(false)}>Vazgeç</Button>
            <Button mode="contained" loading={busy} disabled={!(tl > 0) || busy} onPress={confirm}>{tl > 0 ? `${tl.toFixed(2)} ₺ öde` : 'Öde'}</Button>
          </Dialog.Actions>
        </KbDialog>
      </Portal>
      <WebModal title="Para yükleme" source={web} inject={NO_COOKIE_MODAL} onClose={() => {
          const close = () => { setWeb(null); load('force'); };
          // An abandoned 3D step leaves a pending provision that blocks new top-ups for a while.
          if (!sawBank) return close();
          Alert.alert('Ödeme yarıda kalacak', 'Bankadaki provizyon bir süre açık kalabilir ve bu sürede yeni yükleme yapılamaz. Kapatılsın mı?',
            [{ text: 'Devam et', style: 'cancel' }, { text: 'Kapat', style: 'destructive', onPress: close }]);
        }}
        onNavigate={(url) => {
          if (!url.startsWith(KK)) setSawBank(true);
          // Back on the Kampüs Kart home after the bank step → done; close and refresh the balance.
          if (sawBank && (url === `${KK}/` || url.startsWith(`${KK}/Home`))) { setWeb(null); load('force'); }
        }} />
    </Card>
  );
}

const styles = StyleSheet.create({
  quick: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  card: { borderRadius: 16 },
  content: { gap: 4, paddingVertical: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  big: { fontWeight: '800', letterSpacing: -1 },
  dim: { opacity: 0.8 },
});

// ─── HomeScreen ──────────────────────────────────────────────────────────────────────────────────────────
type Food = { Baslik: string; Tarih: string; Yemek: string[] };
type Props = { session: LoginSession; go: (k: string) => void; gno: number | null; unread: number };

const DAY = 86400000;
const left = (d: Date) => {
  const ms = d.getTime() - Date.now();
  if (ms < DAY) return { big: `${Math.max(1, Math.round(ms / 3600000))}`, unit: 'saat' };
  return { big: `${Math.round(ms / DAY)}`, unit: 'gün' };
};

// GetFoodMenus is always lunch; take today's menu by meal like the Yemekhane screen (dinner from 14:00).
async function todayMenu(): Promise<Food> {
  const d = new Date();
  const m = await ituLive.getDailyMenu(isoDay(d), d.getHours() >= 14 ? 1 : 0);
  if (m.FoodList?.length) return { Baslik: m.Baslik, Tarih: m.Tarih, Yemek: m.FoodList.map((x) => x.FoodName) };
  const f = await ituLive.getFoodMenus(); // no menu by date (weekend/holiday): whatever the old endpoint has
  return { Baslik: f.Baslik, Tarih: f.Tarih, Yemek: f.Yemek ?? [] };
}

// Bento home: big tonal tiles (Material 3 Expressive shapes) that open their module on tap.
// ─── optional home blocks: each loads its own data, and only while it is switched on ──────────────────────
function InfoCard({ icon, title, go, children }: { icon: string; title: string; go: () => void; children: ReactNode }) {
  const c = useTheme().colors;
  return (
    <Pressable onPress={go} accessibilityRole="button" accessibilityLabel={title} android_ripple={{ foreground: true }}
      style={[homeStyles.card, { backgroundColor: c.elevation.level2 }]}>
      <View style={homeStyles.laterRow}>
        <Icon source={icon} size={18} color={c.primary} />
        <Text variant="labelLarge" style={[homeStyles.flex, { color: c.primary }]}>{title}</Text>
        <Icon source="chevron-right" size={18} color={c.onSurfaceVariant} />
      </View>
      {children}
    </Pressable>
  );
}

// A block's non-data state: shimmer while loading, the error or empty sentence otherwise.
function Status({ s, empty = '' }: { s: { loading: boolean; error: string | null }; empty?: string }) {
  const c = useTheme().colors;
  if (s.error) return <Text variant="bodyMedium" style={{ color: c.error }}>{s.error}</Text>;
  return s.loading || !empty ? <Placeholder /> : <Text variant="bodyMedium" style={{ color: c.onSurfaceVariant }}>{empty}</Text>;
}

function LessonsBlock({ go }: { go: () => void }) {
  const s = useLoad(fetchKepler), c = useTheme().colors;
  const d = new Date(), now = d.getHours() * 60 + d.getMinutes();
  const rows = todayLessons((s.data?.sc ?? []).map((x) => ({ code: `${x.bransKodu} ${x.dersKodu}`, name: x.dersAdiTR, yerZaman: x.yerZamanBilgiTR })), d.getDay(), now);
  return (
    <InfoCard icon="school-outline" title="Bugünün dersleri" go={go}>
      {rows.length ? rows.map((l) => (
        <View key={`${l.code}${l.start}`} style={[homeStyles.laterRow, l.state === 'done' && { opacity: 0.45 }]}>
          <Text variant="labelLarge" style={{ color: l.state === 'now' ? c.primary : c.onSurfaceVariant, width: 44 }}>{l.start}</Text>
          <View style={homeStyles.flex}>
            <Text variant="bodyMedium" numberOfLines={1} style={{ color: c.onSurface, fontWeight: l.state === 'now' || l.state === 'next' ? '700' : '400' }}>{l.code} · {l.name}</Text>
            <Text variant="bodySmall" numberOfLines={1} style={{ color: c.onSurfaceVariant }}>{l.state === 'now' ? 'Şu an · ' : l.state === 'next' ? 'Sıradaki · ' : ''}{l.place}</Text>
          </View>
        </View>
      )) : <Status s={s} empty='Bugün dersin yok.' />}
    </InfoCard>
  );
}

function AnnouncementsBlock({ go }: { go: () => void }) {
  const s = useLoad(() => ituLive.getNinovaFeed()), c = useTheme().colors;
  const list = [...(s.data?.NinovaDuyuruListesi ?? [])].sort((a, b) => parseDate(b.DuyuruTarihi).getTime() - parseDate(a.DuyuruTarihi).getTime()).slice(0, 3);
  return (
    <InfoCard icon="bullhorn-outline" title="Son duyurular" go={go}>
      {list.length ? list.map((x) => (
        <View key={x.DuyuruId}>
          <Text variant="bodyMedium" numberOfLines={1} style={{ color: c.onSurface }}>{x.DuyuruBaslik}</Text>
          <Text variant="bodySmall" style={{ color: c.onSurfaceVariant }}>{x.DersKodu} · {fmtDate(x.DuyuruTarihi)}</Text>
        </View>
      )) : <Status s={s} empty='Duyuru yok.' />}
    </InfoCard>
  );
}

function DormBlock({ go }: { go: () => void }) {
  const s = useLoad(getYurt), c = useTheme().colors, y = s.data;
  const pending = y?.izinTalepleri?.raw.filter((r) => /cancelVacationDemand\(/.test(r)).length ?? 0;
  const noDekont = y?.borcDekont.filter((d) => d.field && !d.doc).length ?? 0;
  return (
    <InfoCard icon="bed-outline" title="Yurt" go={go}>
      {y ? (
        <>
          <Text variant="bodyMedium" style={{ color: c.onSurface }}>{pending ? `${pending} bekleyen izin talebi` : 'Bekleyen izin talebi yok'}</Text>
          <Text variant="bodyMedium" style={{ color: noDekont ? c.error : c.onSurface }}>{noDekont ? `${noDekont} borcun dekontu yüklenmedi` : 'Dekontlar yüklü'}</Text>
        </>
      ) : <Status s={s} />}
    </InfoCard>
  );
}

function CalendarBlock({ go }: { go: () => void }) {
  const s = useLoad(fetchCalendar), c = useTheme().colors;
  const next = s.data?.[0]?.rows.find((r) => !r.past), nd = next ? daysLeft(next) : null;
  return (
    <InfoCard icon="calendar-star" title="Akademik takvim" go={go}>
      {next ? (
        <>
          <Text variant="headlineSmall" style={[homeStyles.bold, { color: c.onSurface }]}>{nd === 'now' ? 'Şimdi' : nd === 0 ? 'Bugün' : `${nd} gün`}</Text>
          <Text variant="bodyMedium" style={{ color: c.onSurface }}>{next.event}</Text>
          <Text variant="bodySmall" style={{ color: c.onSurfaceVariant }}>{next.date}</Text>
        </>
      ) : <Status s={s} empty='Takvim bulunamadı.' />}
    </InfoCard>
  );
}

function RingBlock({ go }: { go: () => void }) {
  const s = useLoad(() => ituLive.getShuttleTimes());
  const info = s.data?.StudentShuttleInformation, c = useTheme().colors;
  const routes = info ? ([[info.Rota1Title, info.Rota1], [info.Rota2Title, info.Rota2]] as const) : [];
  return (
    <InfoCard icon="bus" title="Ring" go={go}>
      {!info ? <Status s={s} /> : routes.map(([title, times]) => {
        const i = nextIdx(times);
        return (
          <View key={title} style={homeStyles.laterRow}>
            <Text variant="bodyMedium" numberOfLines={1} style={[homeStyles.flex, { color: c.onSurface }]}>{title}</Text>
            <Text variant="titleMedium" style={{ color: c.onSurface }}>{i < 0 ? 'Sefer kalmadı' : times[i]}</Text>
          </View>
        );
      })}
    </InfoCard>
  );
}

function ExamBlock({ go }: { go: () => void }) {
  const s = useLoad(fetchFinals), c = useTheme().colors, next = s.data?.[0];
  return (
    <InfoCard icon="calendar-clock-outline" title="Sıradaki final" go={go}>
      {next ? (
        <>
          <Text variant="headlineSmall" style={[homeStyles.bold, { color: c.onSurface }]}>{daysLabel(next.days)} · {time(next.start)}</Text>
          <Text variant="bodyMedium" numberOfLines={1} style={{ color: c.onSurface }}>{next.f.dersKodu} · {next.f.dersAdiTR}</Text>
          <Text variant="bodySmall" style={{ color: c.onSurfaceVariant }}>{room(next.f)}</Text>
        </>
      ) : <Status s={s} empty='Yaklaşan final sınavı yok.' />}
    </InfoCard>
  );
}

function AttendanceBlock({ go }: { go: () => void }) {
  const s = useLoad(fetchAttendance), c = useTheme().colors;
  const known = (s.data ?? []).flatMap((r) => (r.a ? [r.a] : []));
  const held = known.reduce((n, a) => n + a.held, 0), attended = known.reduce((n, a) => n + a.attended, 0);
  const worst = s.data?.[0]?.a ? s.data[0] : null;
  return (
    <InfoCard icon="account-check-outline" title="Devamsızlık" go={go}>
      {known.length ? (
        <>
          <Text variant="headlineSmall" style={[homeStyles.bold, { color: c.onSurface }]}>{held ? pct((attended / held) * 100) : '–'} katılım</Text>
          {worst?.a && <Text variant="bodyMedium" style={{ color: c.onSurface }}>
            {worst.a.left < 0 ? `${worst.s.bransKodu} ${worst.s.dersKodu} sınırı aştı`
              : worst.a.left <= 2 ? `En az hak: ${worst.s.bransKodu} ${worst.s.dersKodu} · ${worst.a.left} saat kaldı` : 'Hiçbir derste risk yok'}
          </Text>}
        </>
      ) : <Status s={s} empty='Yoklama verisi yok.' />}
    </InfoCard>
  );
}

export function HomeScreen({ session, go, gno, unread }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const openDrawer = useContext(DrawerCtx);
  const [food, setFood] = useState<Food | null>(null);
  const [odevler, setOdevler] = useState<Odev[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (mode?: LoadMode) => {
    if (mode !== 'quiet') setLoading(true);
    setError(null);
    // Independent calls: one failing section shouldn't blank the others.
    const [f, o] = await fresh(mode === 'force', () => Promise.allSettled([todayMenu(), ituLive.getUpcomingAssignments()]));
    if (f.status === 'fulfilled') setFood(f.value);
    if (o.status === 'fulfilled') setOdevler(o.value.OdevList ?? []);
    if (f.status === 'rejected' && o.status === 'rejected') setError(humanError(f.reason));
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);
  useQuiet(load);

  const upcoming = odevler.map((o) => ({ o, d: parseDate(o.OdevTeslimBitis) })).filter((x) => x.d.getTime() > Date.now())
    .sort((a, b) => a.d.getTime() - b.d.getTime());
  const [next, ...later] = upcoming;
  const today = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }).toLocaleUpperCase('tr');
  const c = t.colors;
  // Each tile in its module's hue (see MODULES), so the home screen isn't one tonal family.
  const kitty = useContext(Kitty);
  const nv = useHue('orange'), kp = useHue('indigo'), nt = useHue('pink'), fd = useHue('amber');

  const settings = useSettings().settings;
  const blocks: Record<string, ReactNode> = {
    kart: <KartCard key="kart" />,
    teslim: (
    <Tile key="teslim" bg={nv.primaryContainer} fg={nv.onPrimaryContainer} style={homeStyles.tall} onPress={() => go('ninova')} label="En yakın teslim">
      {next ? (
        <>
          <Text style={[homeStyles.num, { color: nv.onPrimaryContainer }]}>{left(next.d).big}<Text style={homeStyles.unit}> {left(next.d).unit}</Text></Text>
          <Text variant="titleSmall" numberOfLines={1} style={{ color: nv.onPrimaryContainer }}>{next.o.DersKodu} · {next.o.OdevBaslik}</Text>
          {/* The tall tile has room for what's after the first deadline. */}
          <View style={homeStyles.later}>
            {later.slice(0, 3).map(({ o, d }) => (
              <View key={o.OdevId} style={homeStyles.laterRow}>
                <Text variant="bodySmall" numberOfLines={1} style={[homeStyles.flex, { color: nv.onPrimaryContainer }]}>{o.DersKodu}</Text>
                <Text variant="labelMedium" style={{ color: nv.onPrimaryContainer }}>{left(d).big} {left(d).unit}</Text>
              </View>
            ))}
          </View>
        </>
      ) : loading ? <View style={homeStyles.later}><Placeholder color={nv.onPrimaryContainer} /></View>
        : <Text variant="titleMedium" style={{ color: nv.onPrimaryContainer, marginTop: 'auto' }}>Teslim yok</Text>}
    </Tile>
    ),
    gno: (
            <Tile key="gno" bg={kp.primaryContainer} fg={kp.onPrimaryContainer} style={homeStyles.blob} onPress={() => go('kepler')} label="GNO">
              <Roll style={[homeStyles.num, { color: kp.onPrimaryContainer }]}>{gno == null ? '–' : gno.toFixed(2).replace('.', ',')}</Roll>
            </Tile>
    ),
    bildirim: (
            <Tile key="bildirim" bg={nt.primaryContainer} fg={nt.onPrimaryContainer} onPress={() => go('notif')} label="Bildirim">
              <Roll style={[homeStyles.num, { color: nt.onPrimaryContainer }]}>{unread}</Roll>
            </Tile>
    ),
    yemek: (
        <Pressable key="yemek" onPress={() => go('food')} accessibilityRole="button" accessibilityLabel="Yemek menüsü"
          style={[homeStyles.card, homeStyles.food, { backgroundColor: c.elevation.level2 }]}>
          <Text variant="titleLarge" style={[homeStyles.bold, { color: c.onSurface }]}>{food?.Baslik ?? 'Günün menüsü'}</Text>
          <View style={homeStyles.chips}>
            {food?.Yemek.length ? food.Yemek.map((y, i) => (
              <View key={i} style={[homeStyles.chip, { backgroundColor: fd.primaryContainer }]}><Icon source={foodIcon('', y)} size={18} color={fd.onPrimaryContainer} /><Text variant="labelLarge" style={{ color: fd.onPrimaryContainer }}>{y}</Text></View>
            )) : loading ? <View style={homeStyles.flex}><Placeholder lines={1} /></View> : <Text style={{ color: c.onSurfaceVariant }}>Menü bulunamadı.</Text>}
          </View>
        </Pressable>
    ),
    odevler: upcoming.length ? (
      <View key="odevler" style={[homeStyles.card, { backgroundColor: c.elevation.level2 }]}>
        <Text variant="titleMedium" style={[homeStyles.bold, { color: c.onSurface }]}>Yaklaşan ödevler</Text>
        {upcoming.slice(0, 5).map(({ o, d }) => (
          <Pressable key={o.OdevId} onPress={() => go('ninova')} style={[homeStyles.laterRow, homeStyles.hit]} accessibilityRole="button"
            accessibilityLabel={`${o.DersKodu} ${o.OdevBaslik}, ${left(d).big} ${left(d).unit} kaldı`} android_ripple={{ borderless: false }}>
            <Text variant="bodyMedium" numberOfLines={1} style={[homeStyles.flex, { color: c.onSurface }]}>{o.DersKodu} · {o.OdevBaslik}</Text>
            <Text variant="labelLarge" style={{ color: c.primary }}>{left(d).big} {left(d).unit}</Text>
          </Pressable>
        ))}
      </View>
    ) : null,
    kisayol: (
      <View key="kisayol" style={homeStyles.chips}>
        {settings.shortcuts.filter((k) => byKey[k]).map((k) => (
          <Pressable key={k} onPress={() => go(k)} accessibilityRole="button" accessibilityLabel={byKey[k].title}
            style={[homeStyles.chip, { backgroundColor: c.secondaryContainer }]}>
            <Icon source={byKey[k].icon} size={18} color={c.onSecondaryContainer} />
            <Text variant="labelLarge" style={{ color: c.onSecondaryContainer }}>{byKey[k].title}</Text>
          </Pressable>
        ))}
      </View>
    ),
    ders: <LessonsBlock key="ders" go={() => go('kepler')} />,
    duyuru: <AnnouncementsBlock key="duyuru" go={() => go('ninova')} />,
    yurt: <DormBlock key="yurt" go={() => go('yurt')} />,
    takvim: <CalendarBlock key="takvim" go={() => go('calendar')} />,
    ring: <RingBlock key="ring" go={() => go('ring')} />,
    sinav: <ExamBlock key="sinav" go={() => go('finals')} />,
    devam: <AttendanceBlock key="devam" go={() => go('attendance')} />,
    hizmetler: <ServicesButton key="hizmetler" onPress={openDrawer} />,
  };
  // Tiles that sit next to each other form one row (teslim tall on the left, the small ones stacked beside it).
  const tileKeys = ['teslim', 'gno', 'bildirim'];
  const order = settings.home.filter((k) => k in blocks);
  const rows: ReactNode[] = [];
  order.forEach((k, i) => {
    if (!tileKeys.includes(k)) { rows.push(blocks[k]); return; }
    if (tileKeys.includes(order[i - 1])) return; // already in the row opened by the group's first tile
    const group = []; for (let j = i; tileKeys.includes(order[j]); j++) group.push(order[j]);
    const small = group.filter((g) => g !== 'teslim');
    rows.push(
      <View key={`row-${k}`} style={homeStyles.row}>
        {group.includes('teslim') && blocks.teslim}
        {group.includes('teslim') ? small.length > 0 && <View style={homeStyles.col}>{small.map((g) => blocks[g])}</View> : small.map((g) => blocks[g])}
      </View>,
    );
  });

  return (
    <View style={[homeStyles.flex, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={homeStyles.body} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load('force')} />}>
        <View style={homeStyles.head}>
          <View style={homeStyles.flex}>
            <Text variant="labelLarge" style={{ color: c.primary, letterSpacing: 0.6 }}>{today}</Text>
            <Text style={[homeStyles.hello, { color: c.onBackground }]} numberOfLines={2} accessibilityRole="header">{kitty ? 'Miyav' : 'Merhaba'}, {session.FirstName}{kitty ? ' 🐱' : ''}</Text>
          </View>
          <IconButton icon={kitty ? 'cat' : 'menu'} mode="contained-tonal" size={26} style={homeStyles.menu} onPress={openDrawer} accessibilityLabel="Tüm hizmetler" />
        </View>
        <Offline />

        {error && <Banner visible actions={[{ label: 'Tekrar dene', onPress: () => load('force') }]}>{error}</Banner>}
        {rows}
        <BarSpace />
      </ScrollView>
    </View>
  );
}

// ─── Tüm hizmetler ───────────────────────────────────────────────────────────────────────────────────────
// Home button → bottom sheet: groups (tree level 1) → a group's modules as tiles (level 2). Groups come from MODULES.
function ServicesButton({ onPress }: { onPress: () => void }) {
  const c = useTheme().colors;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Tüm hizmetler" android_ripple={{ foreground: true }}
      style={[homeStyles.services, { backgroundColor: c.primaryContainer }]}>
      <Icon source="view-grid-outline" size={28} color={c.onPrimaryContainer} />
      <View style={homeStyles.flex}>
        <Text variant="titleMedium" style={[homeStyles.bold, { color: c.onPrimaryContainer }]}>Tüm hizmetler</Text>
        <Text variant="bodySmall" style={{ color: c.onPrimaryContainer, opacity: 0.8 }}>{servicesGroups().reduce((n, g) => n + g[1].length, 0)} hizmet · {servicesGroups().length} grup</Text>
      </View>
      <Icon source="chevron-right" size={24} color={c.onPrimaryContainer} />
    </Pressable>
  );
}

const servicesGroups = () => {
  const g = new Map<string, typeof MODULES>();
  for (const m of MODULES) if (m.group) g.set(m.group, [...(g.get(m.group) ?? []), m]);
  return [...g.entries()];
};

function ServiceTile({ m, onPress }: { m: (typeof MODULES)[number]; onPress: () => void }) {
  const h = useHue(m.hue), c = useTheme().colors;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={m.title} android_ripple={{ foreground: true }}
      style={[homeStyles.serviceTile, { backgroundColor: c.elevation.level3 }]}>
      <Icon source={m.icon} size={28} color={h.primary} />
      <Text variant="titleSmall" style={{ color: c.onSurface }}>{m.title}</Text>
    </Pressable>
  );
}

// A group's own symbol (its first module's icon read as that module, e.g. Kampüs looked like Yemek).
const GROUP_ICON: Record<string, string> = { Dersler: 'school', Planlama: 'chart-timeline-variant', 'Kampüs': 'domain', 'Rehber ve yardım': 'lifebuoy', Hesap: 'account-circle' };
function GroupRow({ title, mods, onPress }: { title: string; mods: typeof MODULES; onPress: () => void }) {
  const h = useHue(mods[0].hue), c = useTheme().colors;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}: ${mods.length} hizmet`} android_ripple={{ foreground: true }}
      style={[homeStyles.groupRow, { backgroundColor: c.elevation.level3 }]}>
      <View style={[homeStyles.groupIcon, { backgroundColor: h.primaryContainer }]}><Icon source={GROUP_ICON[title] ?? mods[0].icon} size={22} color={h.onPrimaryContainer} /></View>
      <View style={homeStyles.flex}>
        <Text variant="titleMedium" style={{ color: c.onSurface }}>{title}</Text>
        <Text variant="bodySmall" style={{ color: c.onSurfaceVariant }}>{mods.map((m) => m.title).join(', ')}</Text>
      </View>
      <Text variant="labelLarge" style={{ color: c.onSurfaceVariant }}>{mods.length}</Text>
      <Icon source="chevron-right" size={20} color={c.onSurfaceVariant} />
    </Pressable>
  );
}

// Slides up over the screen and back down with AOSP's emphasized curves (decelerate in 450 ms, accelerate out 250 ms).
// Opened by the home button and the header's menu button (the old side drawer is gone).
export function ServicesSheet({ open, onClose, go, who }: { open: boolean; onClose: () => void; go: (key: string) => void; who: string }) {
  const c = useTheme().colors, insets = useSafeAreaInsets();
  const [group, setGroup] = useState<string | null>(null);
  const [mounted, setMounted] = useState(open);
  const h = Dimensions.get('window').height;
  // Reanimated (UI-thread worklets), like the screen transitions that run at the full refresh rate; the sheet used to run on
  // RN's Animated and showed ~60 fps repeats on a 120 Hz screen. The texture hint keeps the big subtree a single GPU layer while it slides.
  const p = useSharedValue(0);
  const [moving, setMoving] = useState(false);
  const done = () => { setMounted(false); setGroup(null); };
  useEffect(() => {
    setMoving(true);
    const t = setTimeout(() => setMoving(false), open ? 500 : 300);
    if (open) {
      setMounted(true);
      p.value = withTiming(1, { duration: 450, easing: Easing.bezier(0.05, 0.7, 0.1, 1) });
    } else {
      p.value = withTiming(0, { duration: 250, easing: Easing.bezier(0.3, 0, 0.8, 0.15) }, (fin) => { if (fin) runOnJS(done)(); });
    }
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const scrimStyle = useAnimatedStyle(() => ({ opacity: p.value * 0.5 }));
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - p.value) * h }] }));
  if (!mounted) return null;
  const groups = servicesGroups(), current = groups.find((g) => g[0] === group);
  return (
    <Portal>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, scrimStyle]}>
        <Pressable style={homeStyles.flex} onPress={onClose} accessibilityLabel="Kapat" />
      </Animated.View>
      <Animated.View renderToHardwareTextureAndroid={moving} style={[homeStyles.sheet, { backgroundColor: c.elevation.level2, paddingBottom: insets.bottom + 16 }, sheetStyle]}>
        <View style={[homeStyles.grab, { backgroundColor: c.onSurfaceVariant }]} />
        {current ? (
          <>
            <View style={homeStyles.sheetHead}>
              <IconButton icon="arrow-left" mode="contained-tonal" onPress={() => setGroup(null)} accessibilityLabel="Gruplara dön" />
              <View><Text variant="labelMedium" style={{ color: c.onSurfaceVariant }}>Tüm hizmetler</Text><Text variant="headlineSmall" style={homeStyles.bold}>{current[0]}</Text></View>
            </View>
            <ScrollView contentContainerStyle={homeStyles.serviceGrid}>
              {current[1].map((m) => <ServiceTile key={m.key} m={m} onPress={() => go(m.key)} />)}
            </ScrollView>
          </>
        ) : (
          <>
            <Text variant="headlineSmall" style={[homeStyles.bold, homeStyles.sheetTitle]}>Tüm hizmetler</Text>
            <Text variant="bodySmall" style={[homeStyles.who, { color: c.onSurfaceVariant }]}>{who}</Text>
            <ScrollView contentContainerStyle={homeStyles.groupList}>
              {/* Home and Bildirimler have no group (they live in the bottom bar); keep them one tap away here too. */}
              <View style={homeStyles.serviceGrid}>{MODULES.filter((m) => !m.group).map((m) => <ServiceTile key={m.key} m={m} onPress={() => go(m.key)} />)}</View>
              {groups.map(([g, mods]) => <GroupRow key={g} title={g} mods={mods} onPress={() => setGroup(g)} />)}
            </ScrollView>
          </>
        )}
      </Animated.View>
    </Portal>
  );
}

function Tile({ bg, fg, label, style, onPress, children }: { bg: string; fg: string; label: string; style?: ViewStyle; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      android_ripple={{ foreground: true }} style={[homeStyles.tile, { backgroundColor: bg }, style]}>
      <View style={homeStyles.tileHead}><Text variant="labelLarge" style={{ color: fg }}>{label}</Text><Icon source={useContext(Kitty) ? 'paw' : 'arrow-top-right'} size={16} color={fg} /></View>
      {children}
    </Pressable>
  );
}

const homeStyles = StyleSheet.create({
  services: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, height: 64, borderRadius: 16 },
  who: { marginBottom: 10 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '85%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 10 },
  grab: { alignSelf: 'center', width: 32, height: 4, borderRadius: 2, opacity: 0.4, marginBottom: 12 },
  sheetTitle: { marginBottom: 10 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  groupList: { gap: 4, paddingBottom: 8 },
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 12 },
  groupIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  serviceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 },
  serviceTile: { width: '48.5%', height: 104, borderRadius: 16, padding: 14, justifyContent: 'space-between' },
  flex: { flex: 1 },
  body: { padding: 16, gap: 10, paddingBottom: 24 },
  head: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 4, paddingTop: 8, paddingBottom: 6 },
  hello: { fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.5, marginTop: 4 },
  menu: { borderRadius: 14, width: 52, height: 52, margin: 0 },
  row: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 10 },
  tile: { borderRadius: 16, padding: 18, overflow: 'hidden', flex: 1 },
  tall: { minHeight: 200 },
  later: { marginTop: 'auto', gap: 4, paddingTop: 12 },
  laterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hit: { minHeight: 40 },
  blob: {},
  tileHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  num: { fontSize: 34, fontWeight: '800', letterSpacing: -0.5, marginTop: 4 },
  unit: { fontSize: 18, fontWeight: '600' },
  card: { borderRadius: 16, padding: 16, gap: 10 },
  food: { padding: 20, gap: 12 },
  bold: { fontWeight: '800' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pad: { padding: 16 },
});

// ─── KampusKartScreen ────────────────────────────────────────────────────────────────────────────────────
// Other Kampüs Kart payments open as the site itself (session cookies are shared with the WebView).
const LINKS: [string, string, string][] = [
  ['Kütüphane ceza ödeme', '/Kutuphane/OdemeITU', 'book-outline'],
  ['Fitness / Havuz / Stadyum', '/SosyalTesis/Odeme', 'swim'],
  ['Halı saha / Tenis / Padel', '/SosyalTesis/OdemeDiger', 'tennis'],
  ['Kampüs Kart sitesi', '/', 'web'],
];

export function KampusKartScreen() {
  const [open, setOpen] = useState<[string, string] | null>(null);
  return (
    <View style={kampusKartStyles.flex}>
      <Header title="Kampüs Kart" />
      <ScrollView contentContainerStyle={kampusKartStyles.body}>
        <View style={kampusKartStyles.inset}><KartCard /></View>
        <ListGroup title="Ödemeler ve site">
          {LINKS.map(([t, path, icon]) => (
            <List.Item key={path} title={t} left={(p) => <List.Icon {...p} icon={icon} />} right={(p) => <List.Icon {...p} icon="chevron-right" />} onPress={() => setOpen([t, path])} />
          ))}
        </ListGroup>
        <BarSpace />
      </ScrollView>
      <WebModal title={open?.[0] ?? ''} source={open ? { uri: KK + open[1] } : null} inject={NO_COOKIE_MODAL} onClose={() => setOpen(null)} />
    </View>
  );
}

const kampusKartStyles = StyleSheet.create({ flex: { flex: 1 }, body: { paddingVertical: 12, gap: 4 }, inset: { marginHorizontal: 16 } });

// ─── ProfileScreen ───────────────────────────────────────────────────────────────────────────────────────
export function ProfileScreen({ session }: { session: LoginSession }) {
  const cards = useLoad(() => ituLive.getCardBalance());
  const initials = `${session.FirstName[0] ?? ''}${session.LastName[0] ?? ''}`;
  return (
    <View style={profileStyles.flex}>
      <Header title="Profil" />
      <LoadScroll state={cards}>
        <Card style={profileStyles.card} mode="contained">
          <Card.Content style={profileStyles.me}>
            <Avatar.Text size={64} label={initials} />
            <View style={profileStyles.flex}>
              <Text variant="titleLarge">{session.FirstName} {session.LastName}</Text>
              <Text variant="bodyMedium">{session.UnitName}</Text>
            </View>
          </Card.Content>
        </Card>
        <ListGroup title="Hesap">
        <List.Item key="no" title="Öğrenci numarası" description={session.ITUNumber} left={(p) => <List.Icon {...p} icon="card-account-details-outline" />} />
        <List.Item key="mail" title="E-posta" description={`${session.UserName}@itu.edu.tr`} left={(p) => <List.Icon {...p} icon="email-outline" />} />
        <List.Item key="until" title="Oturum geçerlilik" description={fmtDate(session.ValidUntil)} left={(p) => <List.Icon {...p} icon="shield-check-outline" />} />
        </ListGroup>
        {!!cards.data?.CardList?.length && <ListGroup title="Kartlar">
        {(cards.data?.CardList ?? []).map((c: any, i: number) => (
          <List.Item key={i} title={`${c.KartTipi} kart`} description={`${c.Bakiye} ₺`} left={(p) => <List.Icon {...p} icon="credit-card-outline" />} />
        ))}
        </ListGroup>}
      </LoadScroll>
    </View>
  );
}

const profileStyles = StyleSheet.create({ flex: { flex: 1 }, card: { margin: 16, borderRadius: 16 }, me: { flexDirection: 'row', alignItems: 'center', gap: 16 } });
