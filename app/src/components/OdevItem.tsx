import { Alert } from 'react-native';
import { List } from 'react-native-paper';
import * as DocumentPicker from 'expo-document-picker';
import { downloadSubmitted, openResourceFile, uploadSubmission, type Odev } from '../api/ninova';
import { fmtDate, parseDate } from '../util';
import { Accordion } from './Motion';

export type Run = (label: string, fn: () => Promise<void>, busy?: string, done?: string) => void;

// One assignment: deadline, instructor files, and the zip of what you submitted.
export default function OdevItem({ o, run }: { o: Odev; run: Run }) {
  const past = parseDate(o.OdevTeslimBitis) < new Date();
  const upload = async () => {
    const pick = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (pick.canceled) return;
    const f = pick.assets[0];
    // Ninova keeps one submission per slot: a new upload replaces the old one, so confirm first.
    Alert.alert('Ödevi yükle', `${f.name}\n\n${o.DersKodu} · ${o.OdevBaslik}\nÖnceki yüklemenin yerine geçer.`, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Yükle', onPress: () => run(f.name, () => uploadSubmission(o, f), 'yükleniyor…', 'Yüklendi ✓') },
    ]);
  };
  return (
    <Accordion
      title={`${o.DersKodu} · ${o.OdevBaslik}`}
      description={`${past ? 'Bitti' : 'Son teslim'}: ${fmtDate(o.OdevTeslimBitis)}`}
      left={(p) => <List.Icon {...p} icon={past ? 'clipboard-check-outline' : 'clipboard-text-clock-outline'} />}
    >
      {o.DosyaList?.map((d) => (
        <List.Item key={d.Path} title={d.DosyaAdi} left={(p) => <List.Icon {...p} icon="file-download-outline" />}
          onPress={() => run(d.DosyaAdi, () => openResourceFile(o, d))} />
      ))}
      {!past && <List.Item title="Ödev yükle" description="Dosya seç ve Ninova'ya gönder" left={(p) => <List.Icon {...p} icon="file-upload-outline" />}
        onPress={upload} />}
      <List.Item title="Yüklediğim dosyalar" description="Ninova'ya gönderdiklerin (zip)" left={(p) => <List.Icon {...p} icon="folder-zip-outline" />}
        onPress={() => run('Yüklediğim dosyalar', () => downloadSubmitted(o))} />
    </Accordion>
  );
}
