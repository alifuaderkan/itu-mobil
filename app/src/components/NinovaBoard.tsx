import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Banner, Button, Chip, Dialog, HelperText, List, Menu, Portal, Searchbar, Text, TextInput } from 'react-native-paper';
import { getThread, listBoard, listCourses, newThread, replyThread, type BoardThread, type Course, type Post } from '../api/ninova';
import { courseCounts, organize, pruneSeen, seedSeen, SORTS, type Seen, type SortMode } from '../boardView';
import LinkText from './LinkText';
import { Accordion } from './Motion';

const SEEN_KEY = 'board.seen', SORT_KEY = 'board.sort';

// Every course's message board in one place: search, filter by course or unread, four sort modes, and a "new" mark for
// threads with activity since you last opened them. Opening a thread loads its posts and a reply box.
export default function NinovaBoard({ refreshKey }: { refreshKey: number }) {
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
    }, (e) => setError(e?.message ?? 'Mesaj panoları yüklenemedi'));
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
      <Searchbar placeholder="Konu, kişi veya ders ara" value={q} onChangeText={setQ} style={styles.search} />
      <View style={styles.bar}>
        <Menu visible={sortMenu} onDismiss={() => setSortMenu(false)}
          anchor={<Button icon={current.icon} onPress={() => setSortMenu(true)}>{current.label}</Button>}>
          {SORTS.map((s) => <Menu.Item key={s.key} leadingIcon={s.key === sort ? 'check' : s.icon} title={s.label} onPress={() => pickSort(s.key)} />)}
        </Menu>
        <Button icon="pencil-plus-outline" mode="contained-tonal" onPress={() => setComposing(true)}>Yeni konu</Button>
      </View>
      {!!threads?.length && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip icon="email-mark-as-unread" selected={unread} showSelectedOverlay style={styles.chip} onPress={() => setUnread((u) => !u)}>
            Yeni{unreadTotal ? ` · ${unreadTotal}` : ''}
          </Chip>
          <Chip selected={!active} showSelectedOverlay style={styles.chip} onPress={() => setCourse(null)}>Tümü · {threads.length}</Chip>
          {counts.map((c) => (
            <Chip key={c.code} selected={active === c.code} showSelectedOverlay style={styles.chip}
              onPress={() => setCourse(active === c.code ? null : c.code)}>
              {c.code} · {c.unread ? `${c.unread}/${c.total}` : c.total}
            </Chip>
          ))}
        </ScrollView>
      )}
      {!error && failed.length > 0 && <Banner visible actions={[{ label: 'Tekrar dene', onPress: load }]}>{`Yüklenemeyen pano: ${failed.join(', ')}`}</Banner>}
      {error ? <Banner visible actions={[{ label: 'Tekrar dene', onPress: load }]}>{error}</Banner>
        : !threads ? <Text style={styles.pad}>Mesaj panoları yükleniyor…</Text>
        : !threads.length ? <Text style={styles.pad}>Mesaj yok.</Text>
        : !shown ? (
          <View style={styles.empty}>
            <Text style={styles.pad}>Eşleşen konu yok.</Text>
            <Button onPress={clear}>Filtreleri temizle</Button>
          </View>
        ) : groups.map((g) => (
          <View key={g.title ?? 'all'}>
            {g.title && <List.Subheader>{g.title}</List.Subheader>}
            {g.items.map((t) => <ThreadItem key={t.href} t={t} isNew={t.isNew} onSeen={markSeen} />)}
          </View>
        ))}
      {composing && <NewThreadDialog onClose={(sent) => { setComposing(false); if (sent) load(); }} />}
    </>
  );
}

function ThreadItem({ t, isNew, onSeen }: { t: BoardThread; isNew: boolean; onSeen: (href: string, ts: number) => void }) {
  const [posts, setPosts] = useState<Post[] | string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = () => {
    setBusy(true); setErr(null);
    replyThread(t.href, text.trim())
      .then((p) => { setPosts(p); setText(''); onSeen(t.href, Date.now()); }, (e) => setErr(e?.message ?? 'Gönderilemedi'))
      .finally(() => setBusy(false));
  };
  return (
    <Accordion title={t.title} description={`${t.code} · ${t.author} · ${t.date}`}
      titleStyle={isNew ? styles.newTitle : undefined}
      left={(p) => <List.Icon {...p} icon={isNew ? 'forum' : 'forum-outline'} />}
      onPress={() => {
        onSeen(t.href, t.ts);
        if (posts === null) getThread(t.href).then(setPosts, (e) => setPosts(e?.message ?? 'Yüklenemedi'));
      }}>
      {posts === null ? <Text style={styles.pad}>Yükleniyor…</Text>
        : typeof posts === 'string' ? <Text style={styles.pad}>{posts}</Text>
        : posts.map((p, i) => (
          <View key={i} style={styles.post}>
            <Text variant="labelMedium">{p.author} · {p.date}</Text>
            <LinkText>{p.text}</LinkText>
          </View>
        ))}
      {Array.isArray(posts) && (
        <View style={styles.post}>
          <TextInput mode="outlined" multiline placeholder="Cevap yaz (tüm sınıf görür)" value={text} onChangeText={setText} />
          {err && <HelperText type="error">{err}</HelperText>}
          <Button mode="contained" icon="send" style={styles.send} loading={busy} disabled={busy || !text.trim()} onPress={send}>Gönder</Button>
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
  useEffect(() => { listCourses().then(setCourses, (e) => setErr(e?.message ?? 'Dersler yüklenemedi')); }, []);
  const send = () => {
    if (!course) return;
    setBusy(true); setErr(null);
    newThread(course.path, title.trim(), text.trim())
      .then(() => onClose(true), (e) => { setErr(e?.message ?? 'Gönderilemedi'); setBusy(false); });
  };
  return (
    <Portal>
      <Dialog visible onDismiss={() => !busy && onClose(false)}>
        <Dialog.Title>Yeni konu</Dialog.Title>
        <Dialog.Content style={styles.dialog}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dialogChips}>
            {courses === null ? <Text>Dersler yükleniyor…</Text> : courses.map((c) => (
              <Chip key={c.path} selected={course?.path === c.path} showSelectedOverlay style={styles.chip}
                onPress={() => setCourse(c)}>{c.code || c.label}</Chip>
            ))}
          </ScrollView>
          <TextInput mode="outlined" label="Başlık" value={title} onChangeText={setTitle} />
          <TextInput mode="outlined" label="Mesaj" multiline value={text} onChangeText={setText} style={styles.body} />
          {err && <HelperText type="error">{err}</HelperText>}
        </Dialog.Content>
        <Dialog.Actions>
          <Button disabled={busy} onPress={() => onClose(false)}>Vazgeç</Button>
          <Button loading={busy} disabled={busy || !course || !title.trim() || !text.trim()} onPress={send}>Gönder</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  post: { paddingHorizontal: 24, paddingBottom: 14, gap: 4 },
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
