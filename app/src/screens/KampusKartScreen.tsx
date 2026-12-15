import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { List } from 'react-native-paper';
import { KK, NO_COOKIE_MODAL } from '../api/kampuskart';
import Header, { BarSpace } from '../components/Header';
import KartCard from '../components/KartCard';
import WebModal from '../components/WebModal';

// Other Kampüs Kart payments open as the site itself (session cookies are shared with the WebView).
const LINKS: [string, string, string][] = [
  ['Kütüphane ceza ödeme', '/Kutuphane/OdemeITU', 'book-outline'],
  ['Fitness / Havuz / Stadyum', '/SosyalTesis/Odeme', 'swim'],
  ['Halı saha / Tenis / Padel', '/SosyalTesis/OdemeDiger', 'tennis'],
  ['Kampüs Kart sitesi', '/', 'web'],
];

export default function KampusKartScreen() {
  const [open, setOpen] = useState<[string, string] | null>(null);
  return (
    <View style={styles.flex}>
      <Header title="Kampüs Kart" />
      <ScrollView contentContainerStyle={styles.body}>
        <KartCard />
        <List.Section>
          {LINKS.map(([t, path, icon]) => (
            <List.Item key={path} title={t} left={(p) => <List.Icon {...p} icon={icon} />} onPress={() => setOpen([t, path])} />
          ))}
        </List.Section>
        <BarSpace />
      </ScrollView>
      <WebModal title={open?.[0] ?? ''} source={open ? { uri: KK + open[1] } : null} inject={NO_COOKIE_MODAL} onClose={() => setOpen(null)} />
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, body: { padding: 12, gap: 12 } });
