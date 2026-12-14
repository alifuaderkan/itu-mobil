import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { List } from 'react-native-paper';
import Header, { BarSpace, ListGroup } from '../components/Header';

// Web services the official app opens in a WebView; we hand them to the browser.
const LINKS: [string, string, string][] = [
  ['OBS (SİS)', 'https://obs.itu.edu.tr/ogrenci/', 'school-outline'],
  ['Ninova (web)', 'https://ninova.itu.edu.tr/Kampus1', 'book-open-outline'],
  ['Webmail', 'https://webmail.itu.edu.tr/', 'email-outline'],
  ['Kütüphane', 'https://kutuphane.itu.edu.tr/m/', 'library'],
  ['Etkinlikler', 'https://etkinlik.itu.edu.tr/public/embed/etkinlikler.aspx', 'calendar-star'],
  ['Akademik Kadro', 'https://akademi.itu.edu.tr/', 'account-tie-outline'],
  ['BİDB', 'https://bidb.itu.edu.tr/', 'server-network'],
  ['Mezunlar', 'https://mezun.itu.edu.tr/', 'account-school-outline'],
  ['Aday Öğrenci', 'https://tanitim.itu.edu.tr/', 'account-plus-outline'],
  ['İTÜ 250. Yıl', 'https://250yil.itu.edu.tr/', 'party-popper'],
  ['İTÜ Web Sitesi', 'https://www.itu.edu.tr/', 'web'],
];

export default function LinksScreen() {
  return (
    <View style={styles.flex}>
      <Header title="Bağlantılar" />
      <ScrollView>
        <ListGroup>
        {LINKS.map(([t, url, icon]) => (
          <List.Item key={url} title={t} description={url.replace(/^https:\/\//, '').replace(/\/$/, '')}
            left={(p) => <List.Icon {...p} icon={icon} />} right={(p) => <List.Icon {...p} icon="open-in-new" />}
            onPress={() => Linking.openURL(url)} />
        ))}
        </ListGroup>
        <BarSpace />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
