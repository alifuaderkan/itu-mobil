import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button, Card, Dialog, HelperText, List, Portal, Text, TextInput } from 'react-native-paper';
import type { WebViewProps } from 'react-native-webview';
import { kartHome, KK, topUpRequest } from '../api/kampuskart';
import { parseTL, type Kart } from '../api/html';
import WebModal from './WebModal';

const QUICK = [50, 100, 200];
// Site labels → readable Turkish; unknown rows fall back to the site's own label.
const LABELS: Record<string, string> = { 'YEMEKHANE BAKİYE': 'Yemekhane bakiyesi', 'BAKİYE BEKLEYEN': 'Bekleyen bakiye' };
const label = (k: string) => LABELS[k] ?? k.toLocaleLowerCase('tr');

// Kampüs Kart balance + "Para yükle" (amount → confirm → Akbank 3D page in a WebView).
export default function KartCard() {
  const [kart, setKart] = useState<Kart | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [web, setWeb] = useState<WebViewProps['source'] | null>(null);
  const [sawBank, setSawBank] = useState(false);

  const load = useCallback(() => { setError(null); kartHome().then(setKart, (e) => setError(e?.message ?? 'Kampüs Kart yüklenemedi')); }, []);
  useEffect(load, [load]);

  const tl = parseTL(amount);
  const start = async () => {
    setBusy(true); setError(null);
    try { setWeb(await topUpRequest(tl)); setSawBank(false); setAsking(false); }
    catch (e: any) { setError(e?.message ?? 'Ödeme başlatılamadı'); }
    setBusy(false);
  };
  const [main, ...rest] = kart?.rows ?? [];

  return (
    <Card mode="elevated">
      <Card.Title title="Kampüs Kart" subtitle={kart?.cardNo ? `Kart ${kart.cardNo}` : undefined} left={(p) => <List.Icon {...p} icon="credit-card-outline" />} />
      <Card.Content>
        {kart ? (
          <>
            <Text variant="displaySmall">{main?.[1] ?? '—'}</Text>
            <Text variant="bodySmall">{main && label(main[0])}</Text>
            {rest.map(([k, v]) => <Text key={k} variant="bodySmall">{label(k)}: {v}</Text>)}
          </>
        ) : <Text>{error ?? 'Yükleniyor…'}</Text>}
        {!!error && kart && <HelperText type="error">{error}</HelperText>}
      </Card.Content>
      <Card.Actions>
        {!kart && !!error && <Button onPress={load}>Tekrar dene</Button>}
        <Button mode="contained" icon="plus" disabled={!kart} onPress={() => setAsking(true)}>Para yükle</Button>
      </Card.Actions>

      <Portal>
        <Dialog visible={asking} onDismiss={() => setAsking(false)}>
          <Dialog.Title>Yemekhane karta para yükle</Dialog.Title>
          <Dialog.Content>
            <View style={styles.quick}>{QUICK.map((q) => <Button key={q} mode="outlined" compact onPress={() => setAmount(String(q))}>{q} ₺</Button>)}</View>
            <TextInput mode="outlined" label="Tutar" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} right={<TextInput.Affix text="₺" />} />
            {!!amount.trim() && !(tl > 0) && <HelperText type="error">Tutarı 150 ya da 150,50 gibi yaz</HelperText>}
            <HelperText type="info">Akbank'ın güvenli ödeme sayfası açılacak; kart bilgilerin uygulamadan geçmez.</HelperText>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setAsking(false)}>Vazgeç</Button>
            <Button mode="contained" loading={busy} disabled={!(tl > 0) || busy} onPress={start}>{tl > 0 ? `${tl.toFixed(2)} ₺ öde` : 'Öde'}</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
      <WebModal title="Para yükleme" source={web} onClose={() => {
          const close = () => { setWeb(null); load(); };
          // An abandoned 3D step leaves a pending provision that blocks new top-ups for a while.
          if (!sawBank) return close();
          Alert.alert('Ödeme yarıda kalacak', 'Bankadaki provizyon bir süre açık kalabilir ve bu sürede yeni yükleme yapılamaz. Kapatılsın mı?',
            [{ text: 'Devam et', style: 'cancel' }, { text: 'Kapat', style: 'destructive', onPress: close }]);
        }}
        onNavigate={(url) => {
          if (!url.startsWith(KK)) setSawBank(true);
          // Back on the Kampüs Kart home after the bank step → done; close and refresh the balance.
          if (sawBank && (url === `${KK}/` || url.startsWith(`${KK}/Home`))) { setWeb(null); load(); }
        }} />
    </Card>
  );
}

const styles = StyleSheet.create({ quick: { flexDirection: 'row', gap: 8, marginBottom: 12 } });
