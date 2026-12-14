import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Banner, Button, Chip, Dialog, HelperText, List, Portal, Text, TextInput } from 'react-native-paper';
import { getThread, listBoard, listCourses, newThread, replyThread, type BoardThread, type Course, type Post } from '../api/ninova';
import LinkText from './LinkText';

// Every course's message board, newest thread first; opening a thread loads its posts and a reply box.
export default function NinovaBoard({ refreshKey }: { refreshKey: number }) {
  const [threads, setThreads] = useState<BoardThread[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const load = useCallback(() => {
    setError(null);
    listBoard().then(setThreads, (e) => setError(e?.message ?? 'Mesaj panoları yüklenemedi'));
  }, []);
  useEffect(load, [load, refreshKey]);

  return (
    <>
      <Button icon="pencil-plus-outline" mode="contained-tonal" style={styles.newBtn} onPress={() => setComposing(true)}>Yeni konu</Button>
      {error ? <Banner visible actions={[{ label: 'Tekrar dene', onPress: load }]}>{error}</Banner>
        : !threads ? <Text style={styles.pad}>Mesaj panoları yükleniyor…</Text>
        : !threads.length ? <Text style={styles.pad}>Mesaj yok.</Text>
        : threads.map((t) => <ThreadItem key={t.href} t={t} />)}
      {composing && <NewThreadDialog onClose={(sent) => { setComposing(false); if (sent) load(); }} />}
    </>
  );
}

function ThreadItem({ t }: { t: BoardThread }) {
  const [posts, setPosts] = useState<Post[] | string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = () => {
    setBusy(true); setErr(null);
    replyThread(t.href, text.trim())
      .then((p) => { setPosts(p); setText(''); }, (e) => setErr(e?.message ?? 'Gönderilemedi'))
      .finally(() => setBusy(false));
  };
  return (
    <List.Accordion title={t.title} description={`${t.code} · ${t.author} · ${t.date}`} left={(p) => <List.Icon {...p} icon="forum-outline" />}
      onPress={() => posts === null && getThread(t.href).then(setPosts, (e) => setPosts(e?.message ?? 'Yüklenemedi'))}>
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
    </List.Accordion>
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
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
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
  newBtn: { alignSelf: 'flex-end', margin: 12 },
  send: { alignSelf: 'flex-end', marginTop: 4 },
  dialog: { gap: 10 },
  chips: { gap: 6 },
  chip: { flexShrink: 0 },
  body: { minHeight: 120 },
});
