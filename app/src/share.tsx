import { useIncomingShare } from 'expo-sharing';
import { File } from 'expo-file-system';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Dialog, List, Portal, ProgressBar, Text } from 'react-native-paper';
import { createIzin, getYurt, ituLive, uploadDekont } from './api';
import { confirmDekont, IzinDialog, openDebts } from './campus';
import { fmtDate, isDocument, parseDate, type PickedFile, sharedFiles } from './logic';
import { confirmOdev, type Run } from './ninova';
import { KbDialog, ListGroup, Placeholder, useLoad, useRun } from './ui';

// "Paylaş → İTÜ'm" in another app: asks where the file goes, then sends it. Lives in MainTabs, so a share that arrives while
// signed out waits (natively) until the login is done. The copies are deleted once sent or cancelled.
export function ShareSheet() {
  const { sharedPayloads, resolvedSharedPayloads, isResolving, error, clearSharedPayloads } = useIncomingShare();
  const { run, snackbar } = useRun();
  const [busy, setBusy] = useState(false);
  const files = useMemo(() => sharedFiles(resolvedSharedPayloads).flatMap((f) => {
    const x = new File(f.uri);
    return x.exists ? [{ ...f, size: x.size ?? undefined }] : [];
  }), [resolvedSharedPayloads]);
  // Not closable while sending: closing deletes the file being sent.
  const send: Run = async (...a) => { setBusy(true); await run(...a); setBusy(false); };
  const close = () => { if (!busy) clearSharedPayloads(); };
  const lost = files.length < resolvedSharedPayloads.length || !!error;
  return (
    <Portal>
      {!!sharedPayloads.length && (files.length && !lost ? <Target files={files} busy={busy} send={send} sent={clearSharedPayloads} close={close} /> : (
        <KbDialog visible onDismiss={close}>
          <Dialog.Title>{lost ? 'Dosya okunamadı' : 'Dosya hazırlanıyor'}</Dialog.Title>
          <Dialog.Content>
            {lost ? <Text variant="bodyMedium">Paylaşılan dosya açılamadı. Dosyayı telefona kaydedip yeniden paylaş.</Text> : <ProgressBar indeterminate={isResolving} />}
          </Dialog.Content>
          <Dialog.Actions><Button onPress={close}>{lost ? 'Tamam' : 'Vazgeç'}</Button></Dialog.Actions>
        </KbDialog>
      ))}
      {snackbar}
    </Portal>
  );
}

function Target({ files, busy, send, sent, close }: { files: PickedFile[]; busy: boolean; send: Run; sent: () => void; close: () => void }) {
  const feed = useLoad(() => ituLive.getNinovaFeed()), yurt = useLoad(() => getYurt());
  const [izin, setIzin] = useState(false);
  const odevler = (feed.data?.NinovaOdevListesi ?? []).filter((o) => +parseDate(o.OdevTeslimBitis) > Date.now())
    .sort((a, b) => +parseDate(a.OdevTeslimBitis) - +parseDate(b.OdevTeslimBitis));
  const debts = openDebts(yurt.data), poolId = yurt.data?.poolId, doc = isDocument(files), f = files[0];
  if (izin && poolId) return (
    <IzinDialog shared={f} onClose={() => setIzin(false)} onSend={(r) => {
      setIzin(false);
      send('İzin talebi', () => createIzin(poolId, r).then(sent).finally(() => yurt.reload(true)), 'gönderiliyor…', 'Talep gönderildi ✓');
    }} />
  );
  // What a section shows while it has no rows: loading lines, the error with a retry, or a plain sentence.
  const state = (l: typeof feed | typeof yurt, empty: string) => l.loading && !l.data ? <Placeholder lines={2} />
    : l.error && !l.data ? <Button icon="refresh" onPress={() => l.reload(true)}>{`${l.error} · Tekrar dene`}</Button> : <Text variant="bodyMedium" style={styles.note}>{empty}</Text>;
  return (
    <KbDialog visible onDismiss={close} dismissable={!busy}>
      <Dialog.Title>Nereye yükleyelim?</Dialog.Title>
      <Dialog.Content><Text variant="bodyMedium" numberOfLines={3}>{files.map((x) => x.name).join('\n')}</Text></Dialog.Content>
      {busy && <ProgressBar indeterminate />}
      <Dialog.ScrollArea style={styles.area}><ScrollView>
        <List.Subheader>Ninova ödevi</List.Subheader>
        {odevler.length ? <ListGroup>{odevler.map((o) => (
          <List.Item key={o.OdevId} disabled={busy} title={`${o.DersKodu} · ${o.OdevBaslik}`} titleNumberOfLines={2} description={`Son teslim: ${fmtDate(o.OdevTeslimBitis)}`}
            left={(p) => <List.Icon {...p} icon="clipboard-text-clock-outline" />} onPress={() => confirmOdev(o, files, send, sent)} />
        ))}</ListGroup> : state(feed, 'Teslimi açık ödevin yok.')}
        <List.Subheader>Yurt</List.Subheader>
        {!(debts.length || poolId) ? state(yurt, 'Dekont bekleyen borcun yok.')
          : !doc ? <Text variant="bodyMedium" style={styles.note}>Yurda tek seferde bir fotoğraf ya da PDF yüklenebilir.</Text> : <ListGroup>
            {debts.map((x) => (
              <List.Item key={x.key} disabled={busy} title={`${x.ay} dekontu`} description={x.row.filter(Boolean).join(' · ')} left={(p) => <List.Icon {...p} icon="receipt-text-outline" />}
                onPress={() => confirmDekont(x.row, f, () => send(f.name, () => uploadDekont(x.key, f).then(sent).finally(() => yurt.reload(true)), 'yükleniyor…', 'Dekont yüklendi ✓'))} />
            ))}
            {!!poolId && <List.Item disabled={busy} title="İzin belgesi" description="Raporlu ya da idari izin talebi oluştur" left={(p) => <List.Icon {...p} icon="calendar-plus" />} onPress={() => setIzin(true)} />}
          </ListGroup>}
      </ScrollView></Dialog.ScrollArea>
      <Dialog.Actions><Button disabled={busy} onPress={close}>Vazgeç</Button></Dialog.Actions>
    </KbDialog>
  );
}

const styles = StyleSheet.create({ area: { paddingHorizontal: 0 }, note: { paddingHorizontal: 16, paddingBottom: 12, opacity: 0.7 } });
