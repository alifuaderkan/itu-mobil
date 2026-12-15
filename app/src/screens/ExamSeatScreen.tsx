import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Banner, Button, Card, HelperText, List, Text, TextInput } from 'react-native-paper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Header, { BarSpace } from '../components/Header';
import { findExamSeat, type SeatResult } from '../api/exams';
import { allowedUrl, validNo } from '../examSeat';

const KEY = 'seat:url';

// Hall + seat order from a department's exam hall list (PDF link or the announcement page that links it).
export default function ExamSeatScreen({ studentNo }: { studentNo?: string }) {
  const [url, setUrl] = useState('');
  const [no, setNo] = useState(studentNo ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<SeatResult[] | null>(null);
  useEffect(() => { AsyncStorage.getItem(KEY).then((u) => u && setUrl(u)).catch(() => {}); }, []);
  const urlBad = !!url.trim() && !allowedUrl(url);
  const ready = !!allowedUrl(url) && validNo(no) && !busy;

  const search = async () => {
    setBusy(true); setError(null); setResults(null);
    try {
      setResults(await findExamSeat(url.trim(), no.trim()));
      AsyncStorage.setItem(KEY, url.trim()).catch(() => {});
    } catch (e: any) { setError(e?.message ?? 'Aranamadı'); }
    setBusy(false);
  };
  const found = results?.flatMap((r) => r.seats.map((s) => ({ ...s, url: r.url }))) ?? [];

  return (
    <View style={styles.flex}>
      <Header title="Sınav Salonu" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        {error && <Banner visible>{error}</Banner>}
        <TextInput mode="outlined" label="Salon listesi bağlantısı (itu.edu.tr)" value={url} onChangeText={setUrl}
          autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <HelperText type="error" visible={urlBad}>Yalnız https://….itu.edu.tr bağlantıları desteklenir.</HelperText>
        <TextInput mode="outlined" label="Öğrenci numarası" value={no} onChangeText={setNo} keyboardType="number-pad" maxLength={9} />
        <Button mode="contained" icon="magnify" onPress={search} disabled={!ready} loading={busy} style={styles.btn}>Ara</Button>
        {results && !found.length && (
          <Text style={styles.pad}>
            {results.some((r) => r.readable)
              ? 'Numaran bu listede geçmiyor. Başka bir sınavın listesi olabilir.'
              : 'PDF\'in metni okunamadı (taranmış ya da özel yazı tipli olabilir). Listeyi tarayıcıda açıp elle ara.'}
          </Text>
        )}
        {found.map((s, i) => (
          <Card key={i} mode="elevated" style={styles.card}>
            <Card.Title title={s.room || 'Salon belli değil'} subtitle={s.building || undefined}
              left={(p) => <List.Icon {...p} icon="seat-outline" />} />
            <Card.Content>
              <Text variant="titleMedium">{s.order ? `Sıra no: ${s.order}` : 'Sıra no okunamadı'}</Text>
              <Text variant="bodySmall" numberOfLines={1}>{s.url} · sayfa {s.page}</Text>
            </Card.Content>
          </Card>
        ))}
        <Text variant="bodySmall" style={styles.pad}>
          Liste PDF'i bu cihazda taranır, numaran hiçbir yere gönderilmez. Salon ve sıra bilgisi yazı tipine göre hatalı
          çıkabilir; sınavdan önce resmi duyuruyla karşılaştır.
        </Text>
        <BarSpace />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: 16, gap: 4 },
  btn: { marginTop: 12 },
  card: { marginTop: 12 },
  pad: { paddingVertical: 12 },
});
