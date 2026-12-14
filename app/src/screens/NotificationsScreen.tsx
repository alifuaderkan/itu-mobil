import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Appbar, Banner, Chip, List, Text } from 'react-native-paper';
import Header, { BarSpace } from '../components/Header';
import LinkText from '../components/LinkText';
import { ituLive, type Notification } from '../api/client';
import { cleanText, fmtDate } from '../util';
import { take } from '../prefetch';
import { Accordion } from '../components/Motion';

// Course code ("BLG 223E", "ATA 121") from the notification text, so the list shows which class it's about without
// opening each one. ITU notification titles are generic ("Sınıfınıza Duyuru Eklendi"); the course is in the body.
const COURSE = /\b([A-ZÇĞİÖŞÜ]{2,4})\s?(\d{3}[A-Z]{0,2})\b/;
export const courseOf = (n: Pick<Notification, 'Title' | 'SummaryText' | 'ContentText'>) => {
  const m = COURSE.exec(`${n.Title} ${n.SummaryText ?? ''} ${n.ContentText ?? ''}`);
  return m ? `${m[1]} ${m[2]}` : null;
};

export default function NotificationsScreen({ onUnread }: { onUnread: (n: number) => void }) {
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const r = await (take<Awaited<ReturnType<typeof ituLive.getNotifications>>>('notif') ?? ituLive.getNotifications());
      setItems(r.NotificationList ?? []);
      setUnread(r.CountUnread ?? 0);
    } catch (e: any) { setError(e?.message ?? 'Bildirimler yüklenemedi'); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { onUnread(unread); }, [unread, onUnread]);

  // Optimistic: flip locally, roll back if the server refuses.
  const markRead = (n: Notification) => {
    if (n.IsRead) return;
    const set = (v: boolean) => {
      setItems((xs) => xs.map((x) => x.NotificationObjectId === n.NotificationObjectId ? { ...x, IsRead: v } : x));
      setUnread((u) => Math.max(0, u + (v ? -1 : 1)));
    };
    set(true);
    ituLive.markNotificationRead(n.NotificationObjectId).catch(() => set(false));
  };
  const markAll = async () => {
    try { await ituLive.markAllNotificationsRead(); setItems((xs) => xs.map((x) => ({ ...x, IsRead: true }))); setUnread(0); }
    catch (e: any) { setError(e?.message ?? 'İşaretlenemedi'); }
  };

  return (
    <View style={styles.flex}>
      <Header title="Bildirimler" subtitle={unread ? `${unread} okunmamış` : undefined}>
        {unread > 0 && <Appbar.Action icon="email-open-multiple-outline" accessibilityLabel="Tümünü okundu işaretle" onPress={markAll} />}
      </Header>
      <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
        {error && <Banner visible actions={[{ label: 'Tekrar dene', onPress: load }]}>{error}</Banner>}
        {items.map((n) => (
          <Accordion key={n.NotificationObjectId} title={n.Title.trim()} titleNumberOfLines={2}
            titleStyle={!n.IsRead && styles.unread} description={[courseOf(n), fmtDate(n.CreateDate)].filter(Boolean).join(' · ')}
            onPress={() => markRead(n)}
            left={(p) => <List.Icon {...p} icon={n.IsRead ? 'bell-outline' : 'bell-badge'} />}>
            <View style={styles.body}>
              {!!n.ApplicationName && (
                <Chip compact style={[styles.chip, { backgroundColor: n.ApplicationTagColor }]} textStyle={styles.chipText}>{n.ApplicationName}</Chip>
              )}
              <LinkText>{cleanText(n.ContentText)}</LinkText>
            </View>
          </Accordion>
        ))}
        {!items.length && <Text style={styles.pad}>{loading ? 'Yükleniyor…' : 'Bildirim yok.'}</Text>}
        <BarSpace />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  unread: { fontWeight: '700' },
  body: { paddingHorizontal: 24, paddingBottom: 16, gap: 8 },
  chip: { alignSelf: 'flex-start' },
  chipText: { color: '#fff' },
  pad: { padding: 24, textAlign: 'center', opacity: 0.7 },
});
