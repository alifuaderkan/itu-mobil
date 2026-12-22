import * as DocumentPicker from 'expo-document-picker';
import { Alert, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { Banner, Button, Checkbox, Chip, Dialog, HelperText, List, Menu, Portal, Searchbar, SegmentedButtons, Text, TextInput, useTheme } from 'react-native-paper';
import { fresh, swr, type BoardThread, zipNinovaFiles, type Course, downloadSubmitted, type Duyuru, odevDetails, getThread, ituLive, listBoard, listCourses, listFiles, newThread, type NinovaFile, type Odev, openNinovaFile, openResourceFile, type Post, replyThread, uploadSubmission } from './api';
import { markUploaded } from './notifications';
import { cleanText, courseCounts, fmtDate, odevHtml, organize, type PickedFile, parseDate, pruneSeen, seedSeen, type Seen, type SortMode, SORTS, take } from './logic';
import { KbDialog, Accordion, BarSpace, Header, Lazy, LinkText, ListGroup, type LoadMode, useQuiet, useRowFx, useRun, Placeholder, RefreshControl, WebModal, humanError } from './ui';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Animated from 'react-native-reanimated';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── OdevItem ────────────────────────────────────────────────────────────────────────────────────────────
export type Run = (label: string, fn: () => Promise<void>, busy?: string, done?: string) => void;

// Ask, then send. Used by the assignment's own row and for files shared from another app (share.tsx).
export function confirmOdev(o: Odev, files: PickedFile[], run: Run, sent?: () => void) {
  const names = files.map((f, i) => `${i + 1}. ${f.name}`).join('\n');
  // Ninova keeps one submission per slot: a new upload replaces the old one, so confirm first.
  Alert.alert('Ödevi yükle', `${names}\n\n${o.DersKodu} · ${o.OdevBaslik}\nÖnceki yüklemenin yerine geçer.`, [
    { text: 'Vazgeç', style: 'cancel' },
    { text: 'Yükle', onPress: () => run(files.length > 1 ? `${files.length} dosya` : files[0].name, async () => { await uploadSubmission(o, files); markUploaded(o.OdevId).catch(() => {}); sent?.(); }, 'yükleniyor…', 'Yüklendi ✓') },
  ]);
}

// One assignment: deadline, instructor files, and the zip of what you submitted.
export function OdevItem({ o, run }: { o: Odev; run: Run }) {
  const past = parseDate(o.OdevTeslimBitis) < new Date();
  const t = useTheme(), c = t.colors;
  const [detail, setDetail] = useState<{ html: string } | null>(null);
  const openDetails = () => run('Ödev detayları', async () => {
    const d = await odevDetails(o);
    setDetail({ html: odevHtml(`${o.DersKodu} · ${o.OdevBaslik}`, `${past ? 'Bitti' : 'Son teslim'}: ${fmtDate(o.OdevTeslimBitis)}`, d.description, d.slots,
      { bg: c.background, text: c.onSurface, muted: c.onSurfaceVariant, accent: c.primary, line: c.outlineVariant, chip: c.secondaryContainer }) });
  }, 'açılıyor…');
  const upload = async () => {
    // Ninova has one file row per accepted type; the picked files fill them in order.
    const pick = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: true });
    if (!pick.canceled) confirmOdev(o, pick.assets, run);
  };
  return (
    <Accordion
      title={`${o.DersKodu} · ${o.OdevBaslik}`}
      description={`${past ? 'Bitti' : 'Son teslim'}: ${fmtDate(o.OdevTeslimBitis)}`}
      left={(p) => <List.Icon {...p} icon={past ? 'clipboard-check-outline' : 'clipboard-text-clock-outline'} />}
    >
      <List.Item title="Ödev detayları" description="Açıklama ve yüklenmesi istenen dosyalar" left={(p) => <List.Icon {...p} icon="text-box-search-outline" />}
        onPress={openDetails} />
      {detail && <WebModal title="Ödev detayları" source={{ html: detail.html, baseUrl: 'https://localhost/' }} onClose={() => setDetail(null)}
        onLink={(u) => { if (/^(https?|mailto|tel):/i.test(u)) Linking.openURL(u).catch(() => {}); }} />}
      {o.DosyaList?.map((d) => (
        <List.Item key={d.Path} title={d.DosyaAdi} left={(p) => <List.Icon {...p} icon="file-download-outline" />}
          onPress={() => run(d.DosyaAdi, () => openResourceFile(o, d))} />
      ))}
      {!past && <List.Item title="Ödev yükle" description="Bir ya da birkaç dosya seç, Ninova'ya gönder" left={(p) => <List.Icon {...p} icon="file-upload-outline" />}
        onPress={upload} />}
      <List.Item title="Yüklediğim dosyalar" description="Ninova'ya gönderdiklerin (zip)" left={(p) => <List.Icon {...p} icon="folder-zip-outline" />}
        onPress={() => run('Yüklediğim dosyalar', () => downloadSubmitted(o))} />
    </Accordion>
  );
}

// ─── NinovaFiles ─────────────────────────────────────────────────────────────────────────────────────────
// Ninova's row icon (ikon-<kind>.png) → file extension + a type-specific icon. The listing name has no extension;
// we append the type's (the real downloaded file keeps its own name via Content-Disposition).
const KIND: Record<string, { ext: string; icon: string }> = {
  pdf: { ext: 'pdf', icon: 'file-pdf-box' },
  word: { ext: 'docx', icon: 'file-word-box' },
  excel: { ext: 'xlsx', icon: 'file-excel-box' },
  ppt: { ext: 'pptx', icon: 'file-powerpoint-box' },
  zip: { ext: 'zip', icon: 'folder-zip-outline' },
  html: { ext: 'html', icon: 'language-html5' },
  jpg: { ext: 'jpg', icon: 'file-image-outline' },
  png: { ext: 'png', icon: 'file-image-outline' },
  txt: { ext: 'txt', icon: 'file-document-outline' },
  klasor: { ext: '', icon: 'folder-outline' },
};
const withExt = (name: string, ext: string) => (ext && !new RegExp(`\\.${ext}$`, 'i').test(name) ? `${name}.${ext}` : name);

// A ?g link: a file opens the share sheet; a folder expands in place.
function FileRow({ f, run, picked, onPick }: { f: NinovaFile; run: Run; picked: boolean; onPick: () => void }) {
  const [children, setChildren] = useState<NinovaFile[] | null>(null);
  useEffect(() => { // an open folder follows background refreshes of its listing
    if (children === null) return;
    const g = () => { openNinovaFile(f).then((r) => r && setChildren(r), () => {}); };
    swr.listeners.add(g);
    return () => { swr.listeners.delete(g); };
  }, [children === null]);
  const k = f.kind ? KIND[f.kind] : undefined;
  const folder = children !== null || f.kind === 'klasor' || (!f.kind && /klasor|folder/i.test(f.name));
  return (
    <View>
      <List.Item title={folder ? f.name : withExt(f.name, k?.ext ?? '')} titleNumberOfLines={2}
        description={[f.size, f.date].filter(Boolean).join(' · ')}
        left={(p) => <List.Icon {...p} icon={folder ? 'folder-outline' : k?.icon ?? 'file-outline'} />}
        right={() => <Checkbox status={picked ? 'checked' : 'unchecked'} onPress={onPick} />}
        onLongPress={onPick}
        onPress={() => children ? setChildren(null)
          : run(f.name, async () => { const sub = await openNinovaFile(f); if (sub) setChildren(sub); }, 'açılıyor…')} />
      {children && <View style={styles.indent}>
        {children.length ? <FileList files={children} run={run} name={f.name} /> : <Text style={styles.pad}>Klasör boş.</Text>}
      </View>}
    </View>
  );
}

// A listing with the web's "Tümünü indir (ZIP)" plus a checkbox per row: the zip holds what is ticked (all if none).
function FileList({ files, run, name }: { files: NinovaFile[]; run: Run; name: string }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const toggle = (h: string) => setSel((s) => { const n = new Set(s); n.has(h) ? n.delete(h) : n.add(h); return n; });
  const fx = useRowFx(files.map((f) => f.href)); // files added/removed by a background refresh animate in/out
  const chosen = files.filter((f) => sel.has(f.href));
  const items = chosen.length ? chosen : files;
  return (
    <View>
      <List.Item title={chosen.length ? `Seçilenleri indir (${chosen.length}) · ZIP` : 'Tümünü indir (ZIP)'} titleStyle={styles.zip}
        left={(p) => <List.Icon {...p} icon="folder-zip-outline" />}
        right={() => (chosen.length ? <Button onPress={() => setSel(new Set())}>Temizle</Button> : null)}
        onPress={() => run(name, () => zipNinovaFiles(items, name), 'zip hazırlanıyor…')} />
      {files.map((f) => <Animated.View key={f.href} {...fx(f.href)}><FileRow f={f} run={run} picked={sel.has(f.href)} onPick={() => toggle(f.href)} /></Animated.View>)}
    </View>
  );
}

type Group = [string, NinovaFile[]];

export function NinovaFiles({ run }: { run: Run }) {
  const [courses, setCourses] = useState<Course[] | string | null>(null);
  const [active, setActive] = useState<Set<string>>(new Set()); // this term's course paths (IsActive)
  useEffect(() => {
    const get = () => listCourses().then(setCourses, (e) => setCourses((c) => c ?? humanError(e)));
    get();
    swr.listeners.add(get); // a background refresh found a new course
    // Mobile class list carries IsActive; failure just means one flat list.
    ituLive.getClassList().then(
      (r) => setActive(new Set((r.SinifList ?? []).filter((s) => s.IsActive).map((s) => `/Sinif/${s.DersId}.${s.SinifId}`))),
      () => {});
    return () => { swr.listeners.delete(get); };
  }, []);
  if (courses === null) return <Text style={styles.pad}>Ninova'ya bağlanılıyor…</Text>;
  if (typeof courses === 'string') return <Text style={styles.pad}>{courses}</Text>;

  const card = (c: Course) => (
    <Lazy<Group> flush key={c.path} title={c.code || c.label} description={c.code ? c.label : undefined} icon="folder-outline"
      empty="Dosya yok." load={async () => {
        const [ders, sinif] = await Promise.all([listFiles(`${c.path}/DersDosyalari`), listFiles(`${c.path}/SinifDosyalari`).catch(() => [])]);
        // Only non-empty folders; both empty → the course shows "Dosya yok."
        return ([['Ders Dosyaları', ders], ['Sınıf Dosyaları', sinif]] as Group[]).filter(([, f]) => f.length);
      }}
      render={([title, files]) => (
        <View key={title}>
          <Accordion flush title={title} description={`${files.length} öğe`} left={(p) => <List.Icon {...p} icon="folder-outline" />}>
            <FileList files={files} run={run} name={`${c.code || c.label} ${title}`} />
          </Accordion>
        </View>
      )} />
  );

  // Current classes grouped on top, past ones below (like the official app). No IsActive info → one flat list.
  if (!active.size) return <ListGroup>{courses.map(card)}</ListGroup>;
  const current = courses.filter((c) => active.has(c.path));
  const past = courses.filter((c) => !active.has(c.path));
  return (
    <>
      {!!current.length && <List.Subheader>Bu Dönem</List.Subheader>}
      <ListGroup>{current.map(card)}</ListGroup>
      {!!past.length && <List.Subheader>Geçmiş Dönemler</List.Subheader>}
      <ListGroup>{past.map(card)}</ListGroup>
    </>
  );
}

const styles = StyleSheet.create({
  indent: { paddingLeft: 12 },
  pad: { padding: 16, textAlign: 'center', opacity: 0.7 },
  zip: { fontWeight: '600' },
});

// ─── NinovaBoard ─────────────────────────────────────────────────────────────────────────────────────────
const SEEN_KEY = 'board.seen', SORT_KEY = 'board.sort';

// Every course's message board in one place: search, filter by course or unread, four sort modes, and a "new" mark for
// threads with activity since you last opened them. Opening a thread loads its posts and a reply box.
export function NinovaBoard({ refreshKey }: { refreshKey: number }) {
  const [threads, setThreads] = useState<BoardThread[] | null>(null);
  const [seen, setSeen] = useState<Seen>({});
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const [composing, setComposing] = useState(false);
  const [q, setQ] = useState('');
  const [course, setCourse] = useState<string | null>(null);
  const [unread, setUnread] = useState(false);
  const [sort, setSort] = useState<SortMode>('new');
  const [sortMenu, setSortMenu] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(SORT_KEY).then((v) => { if (SORTS.some((s) => s.key === v)) setSort(v as SortMode); }, () => {});
  }, []);
  const load = useCallback(() => {
    setError(null);
    listBoard().then(async ({ threads: t, failed: f }) => {
      const stored: Seen | null = await AsyncStorage.getItem(SEEN_KEY).then((v) => (v ? JSON.parse(v) : null), () => null);
      const s = pruneSeen(seedSeen(t, stored), t, f);
      if (!stored || Object.keys(s).length !== Object.keys(stored).length) AsyncStorage.setItem(SEEN_KEY, JSON.stringify(s)).catch(() => {});
      setSeen(s); setThreads(t); setFailed(f);
    }, (e) => setError(humanError(e)));
  }, []);
  useEffect(load, [load, refreshKey]);

  const markSeen = useCallback((href: string, ts: number) => setSeen((prev) => {
    if ((prev[href] ?? 0) >= ts) return prev;
    const next = { ...prev, [href]: ts };
    AsyncStorage.setItem(SEEN_KEY, JSON.stringify(next)).catch(() => {});
    return next;
  }), []);
  const pickSort = (k: SortMode) => { setSort(k); setSortMenu(false); AsyncStorage.setItem(SORT_KEY, k).catch(() => {}); };

  const counts = useMemo(() => courseCounts(threads ?? [], seen), [threads, seen]);
  const active = counts.some((c) => c.code === course) ? course : null; // course vanished after refresh → show all
  const groups = useMemo(() => organize(threads ?? [], seen, { q, course: active, unread, sort }), [threads, seen, q, active, unread, sort]);
  const shown = groups.reduce((n, g) => n + g.items.length, 0);
  const unreadTotal = counts.reduce((n, c) => n + c.unread, 0);
  const current = SORTS.find((s) => s.key === sort)!;
  const clear = () => { setQ(''); setCourse(null); setUnread(false); };

  return (
    <>
      <Searchbar placeholder="Konu, kişi veya ders ara" value={q} onChangeText={setQ} style={ninovaBoardStyles.search} />
      <View style={ninovaBoardStyles.bar}>
        <Menu visible={sortMenu} onDismiss={() => setSortMenu(false)}
          anchor={<Button icon={current.icon} onPress={() => setSortMenu(true)}>{current.label}</Button>}>
          {SORTS.map((s) => <Menu.Item key={s.key} leadingIcon={s.key === sort ? 'check' : s.icon} title={s.label} onPress={() => pickSort(s.key)} />)}
        </Menu>
        <Button icon="pencil-plus-outline" mode="contained-tonal" onPress={() => setComposing(true)}>Yeni konu</Button>
      </View>
      {!!threads?.length && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={ninovaBoardStyles.chips}>
          <Chip icon="email-mark-as-unread" selected={unread} showSelectedOverlay style={ninovaBoardStyles.chip} onPress={() => setUnread((u) => !u)}>
            Yeni{unreadTotal ? ` · ${unreadTotal}` : ''}
          </Chip>
          <Chip selected={!active} showSelectedOverlay style={ninovaBoardStyles.chip} onPress={() => setCourse(null)}>Tümü · {threads.length}</Chip>
          {counts.map((c) => (
            <Chip key={c.code} selected={active === c.code} showSelectedOverlay style={ninovaBoardStyles.chip}
              onPress={() => setCourse(active === c.code ? null : c.code)}>
              {c.code} · {c.unread ? `${c.unread}/${c.total}` : c.total}
            </Chip>
          ))}
        </ScrollView>
      )}
      {!error && failed.length > 0 && <Banner visible actions={[{ label: 'Tekrar dene', onPress: load }]}>{`Yüklenemeyen pano: ${failed.join(', ')}`}</Banner>}
      {error ? <Banner visible actions={[{ label: 'Tekrar dene', onPress: load }]}>{error}</Banner>
        : !threads ? <Text style={ninovaBoardStyles.pad}>Mesaj panoları yükleniyor…</Text>
        : !threads.length ? <Text style={ninovaBoardStyles.pad}>Mesaj yok.</Text>
        : !shown ? (
          <View style={ninovaBoardStyles.empty}>
            <Text style={ninovaBoardStyles.pad}>Eşleşen konu yok.</Text>
            <Button onPress={clear}>Filtreleri temizle</Button>
          </View>
        ) : groups.map((g) => (
          <View key={g.title ?? 'all'}>
            {g.title && <List.Subheader>{g.title}</List.Subheader>}
            <ListGroup>{g.items.map((t) => <ThreadItem key={t.href} t={t} isNew={t.isNew} onSeen={markSeen} />)}</ListGroup>
          </View>
        ))}
      {composing && <NewThreadDialog onClose={(sent) => { setComposing(false); if (sent) load(); }} />}
    </>
  );
}

function ThreadItem({ t, isNew, onSeen }: { t: BoardThread; isNew: boolean; onSeen: (href: string, ts: number) => void }) {
  const theme = useTheme();
  const [posts, setPosts] = useState<Post[] | string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = () => {
    setBusy(true); setErr(null);
    replyThread(t.href, text.trim())
      .then((p) => { setPosts(p); setText(''); onSeen(t.href, Date.now()); }, (e) => setErr(humanError(e)))
      .finally(() => setBusy(false));
  };
  return (
    <Accordion title={t.title} description={`${t.code} · ${t.author} · ${t.date}`}
      titleStyle={isNew ? ninovaBoardStyles.newTitle : undefined}
      left={(p) => <List.Icon {...p} icon={isNew ? 'forum' : 'forum-outline'} />}
      onPress={() => {
        onSeen(t.href, t.ts);
        if (posts === null) getThread(t.href).then(setPosts, (e) => setPosts(humanError(e)));
      }}>
      {posts === null ? <View style={ninovaBoardStyles.pad}><Placeholder lines={3} /></View>
        : typeof posts === 'string' ? <Text style={ninovaBoardStyles.pad}>{posts}</Text>
        : posts.map((p, i) => (
          <View key={i} style={[ninovaBoardStyles.post, ninovaBoardStyles.bubble, { backgroundColor: theme.colors.elevation.level3 }]}>
            <Text variant="labelMedium" style={{ color: theme.colors.primary }}>{p.author} · {p.date}</Text>
            <LinkText>{p.text}</LinkText>
          </View>
        ))}
      {Array.isArray(posts) && (
        <View style={ninovaBoardStyles.post}>
          <TextInput mode="outlined" multiline numberOfLines={3} style={ninovaBoardStyles.reply} label="Cevap yaz" placeholder="Tüm sınıf görür" value={text} onChangeText={setText} />
          {err && <HelperText type="error">{err}</HelperText>}
          <Button mode="contained" icon="send" style={ninovaBoardStyles.send} loading={busy} disabled={busy || !text.trim()} onPress={send}>Gönder</Button>
        </View>
      )}
    </Accordion>
  );
}

function NewThreadDialog({ onClose }: { onClose: (sent: boolean) => void }) {
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { listCourses().then(setCourses, (e) => setErr(humanError(e))); }, []);
  const send = () => {
    if (!course) return;
    setBusy(true); setErr(null);
    newThread(course.path, title.trim(), text.trim())
      .then(() => onClose(true), (e) => { setErr(humanError(e)); setBusy(false); });
  };
  return (
    <Portal>
      <KbDialog visible onDismiss={() => !busy && onClose(false)}>
        <Dialog.Title>Yeni konu</Dialog.Title>
        <Dialog.Content style={ninovaBoardStyles.dialog}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={ninovaBoardStyles.dialogChips}>
            {courses === null ? <Text>Dersler yükleniyor…</Text> : courses.map((c) => (
              <Chip key={c.path} selected={course?.path === c.path} showSelectedOverlay style={ninovaBoardStyles.chip}
                onPress={() => setCourse(c)}>{c.code || c.label}</Chip>
            ))}
          </ScrollView>
          <TextInput mode="outlined" label="Başlık" value={title} onChangeText={setTitle} />
          <TextInput mode="outlined" label="Mesaj" multiline value={text} onChangeText={setText} style={ninovaBoardStyles.body} />
          {err && <HelperText type="error">{err}</HelperText>}
        </Dialog.Content>
        <Dialog.Actions>
          <Button disabled={busy} onPress={() => onClose(false)}>Vazgeç</Button>
          <Button loading={busy} disabled={busy || !course || !title.trim() || !text.trim()} onPress={send}>Gönder</Button>
        </Dialog.Actions>
      </KbDialog>
    </Portal>
  );
}

const ninovaBoardStyles = StyleSheet.create({
  post: { marginHorizontal: 12, marginBottom: 8, gap: 8 },
  bubble: { padding: 14, borderRadius: 16, gap: 4 },
  reply: { minHeight: 96 },
  pad: { padding: 24, textAlign: 'center', opacity: 0.7 },
  search: { marginHorizontal: 16, marginTop: 12 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6 },
  empty: { alignItems: 'center', paddingBottom: 16 },
  newTitle: { fontWeight: 'bold' },
  send: { alignSelf: 'flex-end', marginTop: 4 },
  dialog: { gap: 10 },
  chips: { gap: 6, paddingHorizontal: 16, paddingBottom: 8 },
  dialogChips: { gap: 6 },
  chip: { flexShrink: 0 },
  body: { minHeight: 120 },
});

// ─── NinovaScreen ────────────────────────────────────────────────────────────────────────────────────────
type Tab = 'odev' | 'duyuru' | 'mesaj' | 'dosya';

export function NinovaScreen() {
  const [tab, setTab] = useState<Tab>('odev');
  const [odevler, setOdevler] = useState<Odev[]>([]);
  const [duyurular, setDuyurular] = useState<Duyuru[]>([]);
  const [refreshKey, setRefreshKey] = useState(0); // pull-to-refresh also reloads the boards
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { run, snackbar } = useRun();

  const load = useCallback(async (mode?: LoadMode) => {
    if (mode !== 'quiet') setLoading(true);
    setError(null);
    try {
      const r = await ((mode === 'force' ? undefined : take<Awaited<ReturnType<typeof ituLive.getNinovaFeed>>>('ninova')) ?? fresh(mode === 'force', () => ituLive.getNinovaFeed()));
      // Newest deadline first; open assignments float to the top.
      const now = Date.now();
      setOdevler([...(r.NinovaOdevListesi ?? [])].sort((a, b) => {
        const [da, db] = [+parseDate(a.OdevTeslimBitis), +parseDate(b.OdevTeslimBitis)];
        return (da < now ? 1 : 0) - (db < now ? 1 : 0) || (da < now ? db - da : da - db);
      }));
      setDuyurular(r.NinovaDuyuruListesi ?? []);
    } catch (e) { setError(humanError(e)); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);
  useQuiet(load);

  const empty = (t: string) => loading ? <View style={ninovaStyles.pad}><Placeholder lines={3} /></View> : <Text style={ninovaStyles.pad}>{t}</Text>;

  return (
    <View style={ninovaStyles.flex}>
      <Header title="Ninova" />
      <SegmentedButtons style={ninovaStyles.seg} value={tab} onValueChange={(v) => setTab(v as Tab)} buttons={[
        { value: 'odev', label: 'Ödev' }, { value: 'duyuru', label: 'Duyuru' },
        { value: 'mesaj', label: 'Mesaj' }, { value: 'dosya', label: 'Dosya' },
      ]} />
      <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={() => { load('force'); setRefreshKey((k) => k + 1); }} />}>
        {error && <Banner visible actions={[{ label: 'Tekrar dene', onPress: () => load('force') }]}>{error}</Banner>}
        {tab === 'odev' && (odevler.length ? <ListGroup>{odevler.map((o) => <OdevItem key={o.OdevId} o={o} run={run} />)}</ListGroup> : empty('Ödev yok.'))}
        {tab === 'duyuru' && (duyurular.length ? <ListGroup>{duyurular.map((d) => (
          <Accordion key={d.DuyuruId} title={d.DuyuruBaslik} description={`${d.DersKodu} · ${fmtDate(d.DuyuruTarihi)}`}
            left={(p) => <List.Icon {...p} icon="bullhorn-outline" />}>
            <LinkText style={ninovaStyles.body}>{`${cleanText(d.DuyuruAciklama)}\n\n— ${d.YetkiliAdSoyad}`}</LinkText>
          </Accordion>
        ))}</ListGroup> : empty('Duyuru yok.'))}
        {tab === 'dosya' && <NinovaFiles run={run} />}
        {tab === 'mesaj' && <NinovaBoard refreshKey={refreshKey} />}
        <BarSpace />
      </ScrollView>
      {snackbar}
    </View>
  );
}

const ninovaStyles = StyleSheet.create({
  flex: { flex: 1 },
  seg: { margin: 12 },
  pad: { padding: 24, textAlign: 'center', opacity: 0.7 },
  body: { paddingHorizontal: 24, paddingBottom: 16, lineHeight: 20 },
});
