// Community course data from itu-helper (github.com/itu-helper/data), pipe-separated.
// Used for empty-room lookup and prerequisite text — things the student APIs don't expose.
// Cached a day in AsyncStorage; these files are a few MB and change rarely.
import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE = 'https://raw.githubusercontent.com/itu-helper/data/refs/heads/main';
const DAY = 24 * 60 * 60 * 1000;

async function psv(name: string): Promise<string[][]> {
  const key = `ituhelper:${name}`;
  const cached = await AsyncStorage.getItem(key).catch(() => null);
  if (cached) {
    const { t, rows } = JSON.parse(cached);
    if (Date.now() - t < DAY) return rows;
  }
  const text = await (await fetch(`${BASE}/${name}`)).text();
  const rows = text.split('\n').filter(Boolean).map((l) => l.split('|').map((c) => c.trim()));
  AsyncStorage.setItem(key, JSON.stringify({ t: Date.now(), rows })).catch(() => {});
  return rows;
}

// lessons.psv: crn|code|?|instructor|building|day(English)|time(HH:MM/HH:MM)|room|cap|enrolled|programs
const EN_DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

export type Building = { code: string; name: string };
export const buildings = () => psv('building_codes.psv').then((r) => r.map(([code, name]) => ({ code, name }))
  .filter((b) => b.code).sort((a, b) => a.name.localeCompare(b.name, 'tr')));

// Rooms in `building` free *right now* (not booked by any lesson at the current weekday+time), plus each room's next booking today.
export type FreeRoom = { room: string; freeUntil: string | null }; // freeUntil: next class start today, or null if free all day
export const emptyRooms = async (building: string) => freeRooms(await psv('lessons.psv'), building, new Date());

export function freeRooms(lessons: string[][], building: string, now: Date): FreeRoom[] {
  const day = EN_DAY[now.getDay()];
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const slots = new Map<string, { from: number; to: number }[]>(); // room -> busy intervals today
  for (const [, , , , bld, d, time, room] of lessons) {
    if (bld !== building || d !== day || !room || room === '--' || !time?.includes('/')) continue;
    const [a, b] = time.split('/');
    (slots.get(room) ?? slots.set(room, []).get(room)!).push({ from: toMin(a), to: toMin(b) });
  }
  const out: FreeRoom[] = [];
  for (const [room, busy] of slots) {
    if (busy.some((s) => nowMin >= s.from && nowMin <= s.to)) continue; // in use now (end is HH:29/HH:59, inclusive)
    const next = busy.filter((s) => s.from > nowMin).sort((x, y) => x.from - y.from)[0];
    out.push({ room, freeUntil: next ? `${String(Math.floor(next.from / 60)).padStart(2, '0')}:${String(next.from % 60).padStart(2, '0')}` : null });
  }
  return out.sort((a, b) => a.room.localeCompare(b.room, undefined, { numeric: true }));
}

// courses.psv: code|title|lang|credits|ects|prereqText|type|description. prereqText "Yok" = none.
export type Course = { code: string; title: string; prereq: string };
export async function searchCourses(query: string): Promise<Course[]> {
  const q = query.trim().toUpperCase().replace(/\s+/g, '');
  if (q.length < 2) return [];
  const rows = await psv('courses.psv');
  return rows.filter(([code]) => code && code.replace(/\s+/g, '').toUpperCase().includes(q))
    .slice(0, 40).map(([code, title, , , , prereq]) => ({ code, title, prereq: (prereq ?? '').trim() || 'Yok' }));
}

// "MAT 102 MIN DDveya MAT 102E MIN DD" → "MAT 102 (min DD) veya MAT 102E (min DD)": the source glues "veya"/"ve" onto grades.
export const prettyPrereq = (s: string) => s.replace(/MIN ([A-F]{2}\+?)/g, '(min $1)').replace(/\)\s*(veya|ve)\b/g, ') $1 ')
  .replace(/\s+/g, ' ').trim();
