import { Linking, StyleSheet, View } from 'react-native';
import { Card, List, Text } from 'react-native-paper';
import { ituLive } from '../api/client';
import Header from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';

const GROUPS = ['Security', 'Medical', 'ISG'];
const tel = (n: string) => Linking.openURL(`tel:${n.replace(/[^\d+]/g, '')}`);

// Read-only: the official app's panic-button calls (PanicAlert…) are deliberately not wired up.
export default function EmergencyScreen() {
  const state = useLoad(() => ituLive.getAlertPhones());
  const d = state.data;
  return (
    <View style={styles.flex}>
      <Header title="Acil Durum" />
      <LoadScroll state={state}>
        {d && (
          <Card style={styles.card} mode="contained"><Card.Content><Text variant="titleMedium">{d.AlertSituation}</Text></Card.Content></Card>
        )}
        {d && GROUPS.map((g) => (
          <List.Section key={g} title={d[`${g}AlertPhoneNumberHeader`]}>
            {(d[`${g}AlertPhoneNumberList`] ?? []).map((p: { PhoneNumber: string }) => (
              <List.Item key={p.PhoneNumber} title={p.PhoneNumber} left={(x) => <List.Icon {...x} icon="phone" />} onPress={() => tel(p.PhoneNumber)} />
            ))}
          </List.Section>
        ))}
        <List.Section title="Genel">
          <List.Item title="112 Acil Çağrı" left={(x) => <List.Icon {...x} icon="ambulance" />} onPress={() => tel('112')} />
        </List.Section>
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, card: { margin: 12 } });
