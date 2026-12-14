import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { List, Text } from 'react-native-paper';
import Header from '../components/Header';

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

export default function RadioScreen() {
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
    <View style={styles.flex}>
      <Header title="İTÜ Radyo" />
      {CHANNELS.map((c) => {
        const on = current === c.url;
        const state = on ? (status.playing ? 'Çalıyor' : stuck ? 'Bağlanılamadı — yayın sunucusu yanıt vermiyor' : 'Bağlanıyor…') : '';
        return (
          <List.Item key={c.url} title={c.name} description={[tracks[c.h1], state].filter(Boolean).join('\n')} descriptionNumberOfLines={3}
            left={(p) => <List.Icon {...p} icon={on ? 'stop-circle-outline' : 'play-circle-outline'} />} onPress={() => toggle(c.url)} />
        );
      })}
      <Text style={styles.note}>Yayınlar İTÜ sunucusundan geliyor.</Text>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, note: { padding: 16, opacity: 0.6 } });
