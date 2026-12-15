import { StyleSheet, View } from 'react-native';
import { Avatar, Card, List, Text } from 'react-native-paper';
import { ituLive, type LoginSession } from '../api/client';
import Header, { ListGroup } from '../components/Header';
import { LoadScroll, useLoad } from '../components/useLoad';
import { fmtDate } from '../util';

export default function ProfileScreen({ session }: { session: LoginSession }) {
  const cards = useLoad(() => ituLive.getCardBalance());
  const initials = `${session.FirstName[0] ?? ''}${session.LastName[0] ?? ''}`;
  return (
    <View style={styles.flex}>
      <Header title="Profil" />
      <LoadScroll state={cards}>
        <Card style={styles.card} mode="contained">
          <Card.Content style={styles.me}>
            <Avatar.Text size={64} label={initials} />
            <View style={styles.flex}>
              <Text variant="titleLarge">{session.FirstName} {session.LastName}</Text>
              <Text variant="bodyMedium">{session.UnitName}</Text>
            </View>
          </Card.Content>
        </Card>
        <ListGroup title="Hesap">
        <List.Item key="no" title="Öğrenci numarası" description={session.ITUNumber} left={(p) => <List.Icon {...p} icon="card-account-details-outline" />} />
        <List.Item key="mail" title="E-posta" description={`${session.UserName}@itu.edu.tr`} left={(p) => <List.Icon {...p} icon="email-outline" />} />
        <List.Item key="until" title="Oturum geçerlilik" description={fmtDate(session.ValidUntil)} left={(p) => <List.Icon {...p} icon="shield-check-outline" />} />
        </ListGroup>
        {!!cards.data?.CardList?.length && <ListGroup title="Kartlar">
        {(cards.data?.CardList ?? []).map((c: any, i: number) => (
          <List.Item key={i} title={`${c.KartTipi} kart`} description={`${c.Bakiye} ₺`} left={(p) => <List.Icon {...p} icon="credit-card-outline" />} />
        ))}
        </ListGroup>}
      </LoadScroll>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, card: { margin: 16, borderRadius: 28 }, me: { flexDirection: 'row', alignItems: 'center', gap: 16 } });
