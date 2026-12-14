// Local notifications instead of the official app's Firebase push (we can't get those):
//  - every ~30 min in the background: new ITU notifications, new Ninova assignments, new Kepler in-term grades;
//  - a reminder 1 day before each open assignment's deadline (scheduled on the phone, no polling needed).
// A source's first successful load only records what exists, so old items don't fire (notifyState.ts). State lives in AsyncStorage.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { loadSaved } from './api/auth';
import { ituLive } from './api/client';
import { kepler } from './api/kepler';
import { parseDate } from './util';
import { diff, type Item } from './notifyState';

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

// Everything worth a notification right now, which sources loaded, and the Ninova feed (reused for deadlines).
async function collect(withKepler: boolean) {
  const items: Item[] = [], ok: string[] = [];
  const [notif, feed] = await Promise.allSettled([ituLive.getNotifications(), ituLive.getNinovaFeed()]);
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
async function scheduleDeadlines(odevler: any[]) {
  for (const o of odevler) {
    const at = +parseDate(o.OdevTeslimBitis) - DAY;
    if (at <= Date.now()) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: `deadline-${o.OdevId}`,
      content: { title: `Yarın teslim · ${o.DersKodu}`, body: o.OdevBaslik },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at) },
    });
  }
}

export async function runCheck() {
  if (!(await loadSaved())) return;
  const raw = await AsyncStorage.getItem(STATE);
  const state = raw ? JSON.parse(raw) : null;
  const now = Date.now();
  const withKepler = !state?.lastKepler || now - state.lastKepler > KEPLER_EVERY;
  const { items, ok, odevler } = await collect(withKepler);
  const { say: news, next } = diff(state, items, ok);
  for (const [, t, b] of news) await say(t, b);
  await AsyncStorage.setItem(STATE, JSON.stringify({ ...next, lastKepler: withKepler ? now : state?.lastKepler }));
  if (odevler) await scheduleDeadlines(odevler).catch(() => {});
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
