import { Linking, StyleSheet, View } from 'react-native';
import { List } from 'react-native-paper';
import { ituLive } from '../api/client';
import Header from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';
import { openInMaps } from './MapScreen';

// shortcut: field names (EczaneAdi, Adres, Tel/Phone, Latitude) come from the official bundle; the list was empty when probed.
export default function PharmacyScreen() {
  const state = useLoad(() => ituLive.getPharmacies());
  const list = state.data?.NobetciEczaneList ?? [];
  return (
    <View style={styles.flex}>
      <Header title="Nöbetçi Eczaneler" />
      <LoadScroll state={state} empty={!list.length && 'Şu an listelenen nöbetçi eczane yok.'}>
        {list.map((e, i) => {
          const phone = e.Tel ?? e.Phone ?? e.Telefon;
          return (
            <List.Item key={i} title={e.EczaneAdi ?? e.Eczane} description={[e.Ilce, e.Adres].filter(Boolean).join(' · ')} descriptionNumberOfLines={3}
              left={(p) => <List.Icon {...p} icon="medical-bag" />}
              right={(p) => phone ? <List.Icon {...p} icon="phone" /> : null}
              onPress={() => phone ? Linking.openURL(`tel:${String(phone).replace(/[^\d+]/g, '')}`)
                : e.Latitude && openInMaps(+e.Latitude, +e.Longitude, e.EczaneAdi)} />
          );
        })}
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
