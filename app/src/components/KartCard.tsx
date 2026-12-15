import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button, Card, Dialog, HelperText, List, Portal, Text, TextInput, useTheme } from 'react-native-paper';
import type { WebViewProps } from 'react-native-webview';
import { kartHome, KK, NO_COOKIE_MODAL, topUpRequest } from '../api/kampuskart';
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
            {kart ? <Text variant="displaySmall" style={[on, styles.big]}>{main?.[1] ?? '—'}</Text>
              : <Text style={on}>{error ?? 'Yükleniyor…'}</Text>}
          </View>
          {!kart && !!error ? <Button textColor={fg} onPress={load}>Tekrar dene</Button>
            : <Button mode="contained" icon="plus" buttonColor={dark ? c.primary : c.primaryContainer} textColor={dark ? c.onPrimary : c.onPrimaryContainer}
                disabled={!kart} onPress={() => setAsking(true)}>Yükle</Button>}
        </View>
        {shown.map(([k, v]) => <Text key={k} variant="bodySmall" style={[on, styles.dim]}>{label(k)}: {v}</Text>)}
        {!!error && kart && <HelperText type="error">{error}</HelperText>}
      </Card.Content>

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
            <Button mode="contained" loading={busy} disabled={!(tl > 0) || busy} onPress={confirm}>{tl > 0 ? `${tl.toFixed(2)} ₺ öde` : 'Öde'}</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
      <WebModal title="Para yükleme" source={web} inject={NO_COOKIE_MODAL} onClose={() => {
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

const styles = StyleSheet.create({
  quick: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  card: { borderRadius: 32, borderBottomLeftRadius: 12 },
  content: { gap: 4, paddingVertical: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  big: { fontWeight: '800', letterSpacing: -1 },
  dim: { opacity: 0.8 },
});
