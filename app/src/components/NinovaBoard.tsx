import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Banner, Text } from 'react-native-paper';
import { getThread, listBoard, type BoardThread, type Post } from '../api/ninova';
import Lazy from './Lazy';
import LinkText from './LinkText';

// Every course's message board, newest thread first; opening a thread loads all of its posts.
export default function NinovaBoard({ refreshKey }: { refreshKey: number }) {
  const [threads, setThreads] = useState<BoardThread[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    listBoard().then(setThreads, (e) => setError(e?.message ?? 'Mesaj panoları yüklenemedi'));
  }, []);
  useEffect(load, [load, refreshKey]);

  if (error) return <Banner visible actions={[{ label: 'Tekrar dene', onPress: load }]}>{error}</Banner>;
  if (!threads) return <Text style={styles.pad}>Mesaj panoları yükleniyor…</Text>;
  if (!threads.length) return <Text style={styles.pad}>Mesaj yok.</Text>;
  return threads.map((t) => (
    <Lazy<Post> key={t.href} title={t.title} icon="forum-outline" empty="Mesaj yok."
      description={`${t.code} · ${t.author} · ${t.date}`} load={() => getThread(t.href)}
      render={(p, i) => (
        <View key={i} style={styles.post}>
          <Text variant="labelMedium">{p.author} · {p.date}</Text>
          <LinkText>{p.text}</LinkText>
        </View>
      )} />
  ));
}

const styles = StyleSheet.create({
  post: { paddingHorizontal: 24, paddingBottom: 14, gap: 4 },
  pad: { padding: 24, textAlign: 'center', opacity: 0.7 },
});
