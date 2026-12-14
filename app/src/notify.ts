// Local notifications instead of the official app's Firebase push (we can't get those):
//  - every ~30 min in the background: new ITU notifications, new Ninova assignments, new Kepler in-term grades;
//  - a reminder 1 day before each open assignment's deadline (scheduled on the phone, no polling needed).
// First run only records what exists, so old items don't fire. State lives in AsyncStorage.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { loadSaved } from './api/auth';
import { ituLive } from './api/client';
import { kepler } from './api/kepler';
import { parseDate } from './util';

const TASK = 'itu-check';
const STATE = 'notify.state';
const DAY = 864e5;
type State = { seen: string[] };

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const say = (title: string, body: string) => Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });

// Everything worth a notification right now, as [stable key, title, body].
async function collect(): Promise<[string, string, string][]> {
  const out: [string, string, string][] = [];
  const [notif, feed] = await Promise.allSettled([ituLive.getNotifications(), ituLive.getNinovaFeed()]);
  if (notif.status === 'fulfilled')
    for (const n of notif.value.NotificationList ?? []) if (!n.IsRead) out.push([`n:${n.NotificationObjectId}`, n.Title.trim(), n.SummaryText ?? '']);
  if (feed.status === 'fulfilled')
    for (const o of feed.value.NinovaOdevListesi ?? []) out.push([`o:${o.OdevId}`, `Yeni ödev · ${o.DersKodu}`, o.OdevBaslik]);
  // Kepler needs a web login; skip quietly if it fails.
  try {
    const ds = await kepler.donemler();
    const cur = Math.max(...ds.map((d) => d.akademikDonemId));
    for (const s of await kepler.siniflar(cur))
      for (const g of await kepler.donemIci(s.sinifId))
        if (g.not != null && String(g.not).trim())
          out.push([`g:${s.sinifId}:${g.sinifBasariDegerlendirmeOlcutuId ?? g.degerlendirmeOlcutuAdi}`, `Not girildi · ${s.bransKodu} ${s.dersKodu}`, `${g.degerlendirmeOlcutuAdi}: ${g.not}`]);
  } catch {}
  return out;
}

// Deadline reminders: one per open assignment, 24 h before; rescheduled each run (identifier = OdevId, so no dupes).
async function scheduleDeadlines() {
  const r = await ituLive.getNinovaFeed();
  for (const o of r.NinovaOdevListesi ?? []) {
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
  const state: State | null = raw ? JSON.parse(raw) : null;
  const items = await collect();
  const seen = new Set(state?.seen ?? []);
  if (state) for (const [k, t, b] of items) if (!seen.has(k)) await say(t, b);
  await AsyncStorage.setItem(STATE, JSON.stringify({ seen: [...new Set([...seen, ...items.map(([k]) => k)])].slice(-2000) }));
  await scheduleDeadlines().catch(() => {});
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
