import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { List, Searchbar, Text } from 'react-native-paper';
import { ituLive } from '../api/client';
import Header from '../components/Header';
import LinkText from '../components/LinkText';
import { LoadScroll, useLoad } from '../components/useLoad';
import { cleanText } from '../util';
import { Accordion } from '../components/Motion';

// İTÜ Yardım FAQ (~640 entries). Ticket submission is left to the web (outward action).
export default function HelpScreen() {
  const state = useLoad(() => ituLive.getFaq());
  const [q, setQ] = useState('');
  const hits = useMemo(() => {
    const k = q.trim().toLocaleLowerCase('tr');
    const all = state.data?.FAQList ?? [];
    return (k ? all.filter((f) => `${f.DraftTitle} ${f.BirimAdi}`.toLocaleLowerCase('tr').includes(k)) : all).slice(0, 100);
  }, [q, state.data]);
  return (
    <View style={styles.flex}>
      <Header title="Yardım" subtitle="Sık sorulan sorular" />
      <Searchbar style={styles.search} placeholder="Ara (ör. şifre, eduroam)" value={q} onChangeText={setQ} />
      <LoadScroll state={state} empty={!hits.length && 'Sonuç yok.'}>
        {hits.map((f) => (
          <Accordion key={f.ObjectId} title={f.DraftTitle} titleNumberOfLines={2} description={f.BirimAdi}>
            <LinkText style={styles.body}>{cleanText(f.DraftText.replace(/<[^>]+>/g, ''))}</LinkText>
          </Accordion>
        ))}
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, search: { margin: 12 }, body: { paddingHorizontal: 24, paddingBottom: 16, lineHeight: 20 } });
