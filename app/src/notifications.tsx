import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { fresh, isSubmitted, ituLive, kepler, loadSaved, type Notification, swr } from './api';
import { type Checked, cleanText, diff, fmtDate, type Item, odevOpen, notifText, odevToCheck, parseDate, pruneChecked, take } from './logic';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Appbar, Banner, Chip, List, Text } from 'react-native-paper';
import { Accordion, BarSpace, Header, humanError, LinkText, ListGroup, type LoadMode, Placeholder, RefreshControl, useQuiet } from './ui';

// ─── notify ──────────────────────────────────────────────────────────────────────────────────────────────
// Local notifications instead of the official app's Firebase push (we can't get those):
//  - every ~30 min in the background: new ITU notifications, new Ninova assignments, new Kepler in-term grades;
//  - a reminder 1 day before each open assignment's deadline (scheduled on the phone), cancelled once the Ninova page shows it's uploaded.
// A source's first successful load only records what exists, so old items don't fire (notifyState.ts). State lives in AsyncStorage.

const TASK = 'itu-check';
const STATE = 'notify.state';
const DAY = 864e5;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const say = (title: string, body: string) => Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });

// Grades change rarely, but checking them is the heavy part (full girisv3 SSO + a request per class). Doing it every
// 30 min drained the battery, so the background run only checks Kepler every few hours. Notifications/assignments stay 30 min.
const KEPLER_EVERY = 3 * 3600e3;
// Uploaded assignments are not in the API, only on their Ninova page (a web login + GET each). So only look at the
// ones whose reminder fires within a day, and ask again after the same few hours at most.
const UPLOAD_AHEAD = DAY;

// Everything worth a notification right now, which sources loaded, and the Ninova feed (reused for deadlines).
async function collect(withKepler: boolean) {
  const items: Item[] = [], ok: string[] = [];
  const [notif, feed] = await Promise.allSettled([ituLive.getNotifications(), fresh(true, () => ituLive.getNinovaFeed())]); // not the cached copy: a new assignment would wait for the next run
  if (notif.status === 'fulfilled') {
    ok.push('n');
    for (const n of notif.value.NotificationList ?? []) if (!n.IsRead) items.push([`n:${n.NotificationObjectId}`, (n.Title ?? '').trim(), n.SummaryText ?? '']);
  }
  if (feed.status === 'fulfilled') {
    ok.push('o');
    for (const o of feed.value.NinovaOdevListesi ?? []) items.push([`o:${o.OdevId}`, `Yeni ödev · ${o.DersKodu}`, o.OdevBaslik]);
  }
  // Kepler needs a web login; skip quietly if it fails. Throttled (see KEPLER_EVERY).
  if (withKepler) try {
    const ds = await kepler.donemler();
    const cur = Math.max(...ds.map((d) => d.akademikDonemId));
    for (const s of await kepler.siniflar(cur))
      for (const g of await kepler.donemIci(s.sinifId))
        if (g.not != null && String(g.not).trim())
          items.push([`g:${s.sinifId}:${g.sinifBasariDegerlendirmeOlcutuId ?? g.degerlendirmeOlcutuAdi}`, `Not girildi · ${s.bransKodu} ${s.dersKodu}`, `${g.degerlendirmeOlcutuAdi}: ${g.not}`]);
    ok.push('g');
  } catch {}
  return { items, ok, odevler: feed.status === 'fulfilled' ? feed.value.NinovaOdevListesi ?? [] : null };
}

// Deadline reminders: one per open assignment, 24 h before; rescheduled each run (identifier = OdevId, so no dupes).
// Reminders whose assignment is gone from the list (deleted by the instructor) or known uploaded are cancelled.
async function scheduleDeadlines(odevler: any[], alive: () => boolean) {
  const live = new Set(odevler.map((o) => `deadline-${o.OdevId}`));
  for (const n of await Notifications.getAllScheduledNotificationsAsync()) if (n.identifier.startsWith('deadline-') && !live.has(n.identifier)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  for (const o of odevler) {
    if (!alive()) return;
    const at = +parseDate(o.OdevTeslimBitis) - DAY;
    if (at <= Date.now()) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: `deadline-${o.OdevId}`,
      content: { title: `Yarın teslim · ${o.DersKodu}`, body: o.OdevBaslik },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at) },
    });
  }
}

// App start and the background task can fire together; a second run would read the same state and notify twice.
let running: Promise<void> | null = null;
export const runCheck = () => running ??= check().finally(() => { running = null; });

async function check() {
  const epoch = swr.epoch, alive = () => epoch === swr.epoch; // false once the user signs out: write and announce nothing more
  if (!(await loadSaved())) return;
  const raw = await AsyncStorage.getItem(STATE);
  const state = raw ? JSON.parse(raw) : null;
  const now = Date.now();
  const withKepler = !state?.lastKepler || now - state.lastKepler > KEPLER_EVERY;
  const { items, ok, odevler } = await collect(withKepler);
  if (!alive()) return;
  const { say: news, next } = diff(state, items, ok);
  for (const [, t, b] of news) await say(t, b);
  // Upload checks: pick the assignments to look at and stamp them before asking, so a failed try also waits KEPLER_EVERY.
  // chk (in STATE, wiped with it at sign-out): per assignment id, done = seen uploaded, at = last page check.
  const chk: Checked = odevler ? pruneChecked(state?.chk ?? {}, odevler) : state?.chk ?? {};
  const look = odevler ? odevToCheck(odevler, chk, now, UPLOAD_AHEAD, KEPLER_EVERY) : [];
  for (const o of look) chk[o.OdevId] = { ...chk[o.OdevId], at: now };
  const save = async () => { if (alive()) await AsyncStorage.setItem(STATE, JSON.stringify({ ...next, lastKepler: withKepler ? now : state?.lastKepler, chk })); };
  await save();
  if (!odevler) return;
  await scheduleDeadlines(odevOpen(odevler, chk), alive).catch(() => {}); // reminders first; the page check can only cancel
  for (const o of look) {
    if (!alive()) return;
    try {
      if (!(await isSubmitted(o))) continue;
      chk[o.OdevId] = { done: true, at: now };
      await save();
      await Notifications.cancelScheduledNotificationAsync(`deadline-${o.OdevId}`);
    } catch { break; } // login/network trouble: the rest would fail too, try again after KEPLER_EVERY
  }
}

// After an upload from the app: no reminder for it, and later runs don't schedule it again.
export async function markUploaded(odevId: number) {
  await running?.catch(() => {}); // a running check would overwrite the state we write
  const raw = await AsyncStorage.getItem(STATE);
  const state = raw ? JSON.parse(raw) : { seen: [] }; // no saved state = same as null for diff()
  await AsyncStorage.setItem(STATE, JSON.stringify({ ...state, chk: { ...state.chk, [odevId]: { done: true, at: Date.now() } } }));
  await Notifications.cancelScheduledNotificationAsync(`deadline-${odevId}`);
}

TaskManager.defineTask(TASK, async () => {
  try { await runCheck(); return BackgroundTask.BackgroundTaskResult.Success; }
  catch { return BackgroundTask.BackgroundTaskResult.Failed; }
});

// Called on app start (and from Settings): ask permission, register/unregister the background check.
export async function setNotifications(on: boolean) {
  if (!on) {
    await BackgroundTask.unregisterTaskAsync(TASK).catch(() => {});
    await Notifications.cancelAllScheduledNotificationsAsync();
    return false;
  }
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return false;
  await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 30 }).catch(() => {});
  runCheck().catch(() => {});
  return true;
}

// ─── NotificationsScreen ─────────────────────────────────────────────────────────────────────────────────
// Course code ("BLG 223E", "ATA 121") from the notification text, so the list shows which class it's about without
// opening each one. ITU notification titles are generic ("Sınıfınıza Duyuru Eklendi"); the course is in the body.
const COURSE = /\b([A-ZÇĞİÖŞÜ]{2,4})\s?(\d{3}[A-Z]{0,2})\b/;
export const courseOf = (n: Pick<Notification, 'Title' | 'SummaryText' | 'ContentText'>) => {
  const m = COURSE.exec(`${n.Title} ${n.SummaryText ?? ''} ${n.ContentText ?? ''}`);
  return m ? `${m[1]} ${m[2]}` : null;
};

export function NotificationsScreen({ onUnread }: { onUnread: (n: number) => void }) {
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (mode?: LoadMode) => {
    if (mode !== 'quiet') setLoading(true);
    setError(null);
    try {
      const r = await (take<Awaited<ReturnType<typeof ituLive.getNotifications>>>('notif') ?? ituLive.getNotifications());
      setItems(r.NotificationList ?? []);
      setUnread(r.CountUnread ?? 0);
    } catch (e) { setError(humanError(e)); }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);
  useQuiet(load);
  useEffect(() => { onUnread(unread); }, [unread, onUnread]);

  // Optimistic: flip locally, roll back if the server refuses.
  const markRead = (n: Notification) => {
    if (/(\.\.\.|…)\s*$/.test(n.ContentText ?? '')) ituLive.getNotification(n.NotificationObjectId).then((r) => {
      const full = r.Notification?.ContentText;
      if (full) setItems((xs) => xs.map((x) => x.NotificationObjectId === n.NotificationObjectId ? { ...x, ContentText: full } : x));
    }).catch(() => {}); // keep the short text offline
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
    catch (e) { setError(humanError(e)); }
  };

  return (
    <View style={styles.flex}>
      <Header title="Bildirimler" subtitle={unread ? `${unread} okunmamış` : undefined}>
        {unread > 0 && <Appbar.Action icon="email-open-multiple-outline" accessibilityLabel="Tümünü okundu işaretle" onPress={markAll} />}
      </Header>
      <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} />}>
        {error && <Banner visible actions={[{ label: 'Tekrar dene', onPress: () => load() }]}>{error}</Banner>}
        <ListGroup>{items.map((n) => (
          <Accordion key={n.NotificationObjectId} title={(n.Title ?? '').trim() || 'Bildirim'} titleNumberOfLines={2}
            titleStyle={!n.IsRead && styles.unread} description={[courseOf(n), fmtDate(n.CreateDate)].filter(Boolean).join(' · ')}
            onPress={() => markRead(n)}
            left={(p) => <List.Icon {...p} icon={n.IsRead ? 'bell-outline' : 'bell-badge'} />}>
            <View style={styles.body}>
              {!!n.ApplicationName && (
                <Chip compact style={[styles.chip, { backgroundColor: n.ApplicationTagColor }]} textStyle={styles.chipText}>{n.ApplicationName}</Chip>
              )}
              <LinkText>{cleanText(notifText(n.ContentText))}</LinkText>
            </View>
          </Accordion>
        ))}</ListGroup>
        {!items.length && (loading ? <View style={styles.pad}><Placeholder lines={3} /></View> : <Text style={styles.pad}>Bildirim yok.</Text>)}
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
