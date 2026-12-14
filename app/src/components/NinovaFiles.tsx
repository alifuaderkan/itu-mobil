import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { List, Text } from 'react-native-paper';
import { listCourses, listFiles, openNinovaFile, type Course, type NinovaFile } from '../api/ninova';
import { ituLive } from '../api/client';
import Lazy from './Lazy';
import type { Run } from './OdevItem';
import { Accordion } from './Motion';

// Ninova's row icon (ikon-<kind>.png) → file extension + a type-specific icon. The listing name has no extension;
// we append the type's (the real downloaded file keeps its own name via Content-Disposition).
const KIND: Record<string, { ext: string; icon: string }> = {
  pdf: { ext: 'pdf', icon: 'file-pdf-box' },
  word: { ext: 'docx', icon: 'file-word-box' },
  excel: { ext: 'xlsx', icon: 'file-excel-box' },
  ppt: { ext: 'pptx', icon: 'file-powerpoint-box' },
  zip: { ext: 'zip', icon: 'folder-zip-outline' },
  html: { ext: 'html', icon: 'language-html5' },
  jpg: { ext: 'jpg', icon: 'file-image-outline' },
  png: { ext: 'png', icon: 'file-image-outline' },
  txt: { ext: 'txt', icon: 'file-document-outline' },
  klasor: { ext: '', icon: 'folder-outline' },
};
const withExt = (name: string, ext: string) => (ext && !new RegExp(`\\.${ext}$`, 'i').test(name) ? `${name}.${ext}` : name);

// A ?g link: a file opens the share sheet; a folder expands in place.
function FileRow({ f, run }: { f: NinovaFile; run: Run }) {
  const [children, setChildren] = useState<NinovaFile[] | null>(null);
  const k = f.kind ? KIND[f.kind] : undefined;
  const folder = children !== null || f.kind === 'klasor' || (!f.kind && /klasor|folder/i.test(f.name));
  return (
    <View>
      <List.Item title={folder ? f.name : withExt(f.name, k?.ext ?? '')} titleNumberOfLines={2}
        description={[f.size, f.date].filter(Boolean).join(' · ')}
        left={(p) => <List.Icon {...p} icon={folder ? 'folder-outline' : k?.icon ?? 'file-outline'} />}
        onPress={() => children ? setChildren(null)
          : run(f.name, async () => { const sub = await openNinovaFile(f); if (sub) setChildren(sub); }, 'açılıyor…')} />
      {children && <View style={styles.indent}>
        {children.length ? children.map((c) => <FileRow key={c.href} f={c} run={run} />) : <Text style={styles.pad}>Klasör boş.</Text>}
      </View>}
    </View>
  );
}

type Group = [string, NinovaFile[]];

export default function NinovaFiles({ run }: { run: Run }) {
  const [courses, setCourses] = useState<Course[] | string | null>(null);
  const [active, setActive] = useState<Set<string>>(new Set()); // this term's course paths (IsActive)
  useEffect(() => {
    listCourses().then(setCourses, (e) => setCourses(e?.message ?? 'Dersler yüklenemedi'));
    // Mobile class list carries IsActive; failure just means one flat list.
    ituLive.getClassList().then(
      (r) => setActive(new Set((r.SinifList ?? []).filter((s) => s.IsActive).map((s) => `/Sinif/${s.DersId}.${s.SinifId}`))),
      () => {});
  }, []);
  if (courses === null) return <Text style={styles.pad}>Ninova'ya bağlanılıyor…</Text>;
  if (typeof courses === 'string') return <Text style={styles.pad}>{courses}</Text>;

  const card = (c: Course) => (
    <Lazy<Group> key={c.path} title={c.code || c.label} description={c.code ? c.label : undefined} icon="folder-outline"
      empty="Dosya yok." load={async () => {
        const [ders, sinif] = await Promise.all([listFiles(`${c.path}/DersDosyalari`), listFiles(`${c.path}/SinifDosyalari`).catch(() => [])]);
        // Only non-empty folders; both empty → the course shows "Dosya yok."
        return ([['Ders Dosyaları', ders], ['Sınıf Dosyaları', sinif]] as Group[]).filter(([, f]) => f.length);
      }}
      render={([title, files]) => (
        <View key={title} style={styles.indent}>
          <Accordion title={title} description={`${files.length} öğe`} left={(p) => <List.Icon {...p} icon="folder-outline" />}>
            {files.map((f) => <FileRow key={f.href} f={f} run={run} />)}
          </Accordion>
        </View>
      )} />
  );

  // Current classes grouped on top, past ones below (like the official app). No IsActive info → one flat list.
  if (!active.size) return <>{courses.map(card)}</>;
  const current = courses.filter((c) => active.has(c.path));
  const past = courses.filter((c) => !active.has(c.path));
  return (
    <>
      {!!current.length && <List.Subheader>Bu Dönem</List.Subheader>}
      {current.map(card)}
      {!!past.length && <List.Subheader>Geçmiş Dönemler</List.Subheader>}
      {past.map(card)}
    </>
  );
}

const styles = StyleSheet.create({
  indent: { paddingLeft: 24 },
  pad: { padding: 16, textAlign: 'center', opacity: 0.7 },
});
