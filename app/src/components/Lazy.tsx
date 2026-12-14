import { useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { List, Text } from 'react-native-paper';
import { Accordion } from './Motion';

// Accordion that loads its rows the first time it's opened.
export default function Lazy<T>({ title, description, icon, header, load, render, empty = 'Boş.' }: {
  title: string; description?: string; icon?: string; empty?: string; header?: ReactNode; // header: shown above the rows when open
  load: () => Promise<T[]>; render: (x: T, i: number) => ReactNode;
}) {
  const [rows, setRows] = useState<T[] | string | null>(null);
  return (
    <Accordion title={title} description={description} left={icon ? (p) => <List.Icon {...p} icon={icon} /> : undefined}
      onPress={() => rows === null && load().then(setRows, (e) => setRows(e?.message ?? 'Yüklenemedi'))}>
      {header}
      {rows === null ? <Text style={styles.pad}>Yükleniyor…</Text>
        : typeof rows === 'string' ? <Text style={styles.pad}>{rows}</Text>
        : rows.length ? rows.map(render) : <Text style={styles.pad}>{empty}</Text>}
    </Accordion>
  );
}

const styles = StyleSheet.create({ pad: { padding: 16, textAlign: 'center', opacity: 0.7 } });
