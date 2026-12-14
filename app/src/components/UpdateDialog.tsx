import { useState } from 'react';
import { Linking, ScrollView } from 'react-native';
import { Button, Dialog, Portal, Text } from 'react-native-paper';
import { installUpdate, type Release } from '../update';

// "Yeni sürüm var" dialog: release notes, then download + open the installer (browser as a fallback).
export default function UpdateDialog({ release, onClose }: { release: Release | null; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    if (!release) return;
    setBusy(true); setError(null);
    try { await installUpdate(release); onClose(); }
    catch (e: any) { setError(e?.message ?? 'İndirme başarısız'); }
    setBusy(false);
  };
  return (
    <Portal>
      <Dialog visible={!!release} onDismiss={busy ? undefined : onClose}>
        <Dialog.Title>Yeni sürüm: build {release?.build}</Dialog.Title>
        <Dialog.ScrollArea style={{ maxHeight: 280 }}>
          <ScrollView><Text style={{ paddingVertical: 12 }}>{release?.notes || 'Yenilikler için sürüm sayfasına bak.'}</Text></ScrollView>
        </Dialog.ScrollArea>
        {!!error && <Dialog.Content><Text style={{ color: 'red' }}>{error}</Text></Dialog.Content>}
        <Dialog.Actions>
          {error ? <Button onPress={() => release && Linking.openURL(release.apk)}>Tarayıcıda indir</Button> : <Button disabled={busy} onPress={onClose}>Sonra</Button>}
          <Button mode="contained" loading={busy} disabled={busy} onPress={go}>{busy ? 'İndiriliyor…' : 'Güncelle'}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}
