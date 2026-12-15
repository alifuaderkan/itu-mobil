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
    // Ninova has one file row per accepted type; the picked files fill them in order.
    const pick = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: true });
    if (pick.canceled) return;
    const files = pick.assets;
    const names = files.map((f, i) => `${i + 1}. ${f.name}`).join('\n');
    // Ninova keeps one submission per slot: a new upload replaces the old one, so confirm first.
    Alert.alert('Ödevi yükle', `${names}\n\n${o.DersKodu} · ${o.OdevBaslik}\nÖnceki yüklemenin yerine geçer.`, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Yükle', onPress: () => run(files.length > 1 ? `${files.length} dosya` : files[0].name, () => uploadSubmission(o, files), 'yükleniyor…', 'Yüklendi ✓') },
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
      {!past && <List.Item title="Ödev yükle" description="Bir ya da birkaç dosya seç, Ninova'ya gönder" left={(p) => <List.Icon {...p} icon="file-upload-outline" />}
        onPress={upload} />}
      <List.Item title="Yüklediğim dosyalar" description="Ninova'ya gönderdiklerin (zip)" left={(p) => <List.Icon {...p} icon="folder-zip-outline" />}
        onPress={() => run('Yüklediğim dosyalar', () => downloadSubmitted(o))} />
    </Accordion>
  );
}
