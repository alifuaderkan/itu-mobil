import { useState } from 'react';
import { Alert, Linking, ScrollView } from 'react-native';
import * as Network from 'expo-network';
import { Button, Dialog, Portal, Text } from 'react-native-paper';
import { installUpdate, type Release } from '../update';

// On mobile data, confirm before pulling the ~31 MB APK; on Wi-Fi just go. Unknown network → treat as Wi-Fi (don't block).
async function okToDownload(release: Release): Promise<boolean> {
  const net = await Network.getNetworkStateAsync().catch(() => null);
  if (!net || net.type === Network.NetworkStateType.WIFI) return true;
  const mb = release.size ? ` ~${Math.round(release.size / 1e6)} MB` : '';
  return new Promise((res) => Alert.alert('Mobil veri',
    `Wi-Fi'de değilsin. Güncelleme${mb} mobil verinden inecek. Devam edilsin mi?`,
    [{ text: 'Vazgeç', style: 'cancel', onPress: () => res(false) }, { text: 'Devam', onPress: () => res(true) }]));
}

// "Yeni sürüm var" dialog: release notes, then download + open the installer (browser as a fallback).
export default function UpdateDialog({ release, onClose }: { release: Release | null; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    if (!release) return;
    if (!(await okToDownload(release))) return;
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
