// Message board organising: search, course/unread filters, sort modes and "new since you last opened it". Pure, tested
// by scripts/test-board.mjs.
export type SortMode = 'new' | 'old' | 'course' | 'title';
export const SORTS: { key: SortMode; label: string; icon: string }[] = [
  { key: 'new', label: 'Son etkinlik', icon: 'sort-clock-descending-outline' },
  { key: 'old', label: 'En eski', icon: 'sort-clock-ascending-outline' },
  { key: 'course', label: 'Derse göre', icon: 'format-list-group' },
  { key: 'title', label: 'Başlık (A-Z)', icon: 'sort-alphabetical-ascending' },
];
export type Seen = Record<string, number>; // thread href → last-activity time the user has seen
type T = { href: string; title: string; author: string; code: string; ts: number; preview?: string };
export type Group<X> = { title: string | null; items: (X & { isNew: boolean })[] };

// Case- and accent-insensitive Turkish matching: "ogrenci" finds "Öğrenci", "isik" finds "IŞIK".
export const fold = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
const byTitle = (a: T, b: T) => a.title.localeCompare(b.title, 'tr', { sensitivity: 'base' });

export function organize<X extends T>(threads: X[], seen: Seen, o: { q: string; course: string | null; unread: boolean; sort: SortMode }): Group<X>[] {
  const words = fold(o.q).split(/\s+/).filter(Boolean);
  const items = threads.map((t) => ({ ...t, isNew: (seen[t.href] ?? 0) < t.ts }))
    .filter((t) => (!o.course || t.code === o.course) && (!o.unread || t.isNew)
      && words.every((w) => fold(`${t.title} ${t.author} ${t.code} ${t.preview ?? ''}`).includes(w)));
  if (o.sort === 'title') return [{ title: null, items: items.sort(byTitle) }];
  items.sort((a, b) => (o.sort === 'old' ? a.ts - b.ts : b.ts - a.ts) || byTitle(a, b));
  if (o.sort !== 'course') return [{ title: null, items }];
  const groups = new Map<string, Group<X>>();
  for (const t of items) (groups.get(t.code) ?? groups.set(t.code, { title: t.code, items: [] }).get(t.code)!).items.push(t);
  return [...groups.values()].sort((a, b) => a.title!.localeCompare(b.title!, 'tr'));
}

// Course chips: every course with threads, alphabetical, with total and unread counts.
export function courseCounts(threads: T[], seen: Seen) {
  const m = new Map<string, { code: string; total: number; unread: number }>();
  for (const t of threads) {
    const c = m.get(t.code) ?? m.set(t.code, { code: t.code, total: 0, unread: 0 }).get(t.code)!;
    c.total++; if ((seen[t.href] ?? 0) < t.ts) c.unread++;
  }
  return [...m.values()].sort((a, b) => a.code.localeCompare(b.code, 'tr'));
}

// First run: everything already on the board counts as seen, so only later activity is "new".
export const seedSeen = (threads: T[], seen: Seen | null): Seen =>
  seen ?? Object.fromEntries(threads.map((t) => [t.href, t.ts]));

// Forget threads that are gone (finished terms) so the record doesn't grow forever. Only when every board loaded and
// something came back: an empty or partial load would wipe the record and make every old thread look new.
export function pruneSeen(seen: Seen, threads: T[], failed: string[]): Seen {
  if (failed.length || !threads.length) return seen;
  const live = new Set(threads.map((t) => t.href));
  return Object.fromEntries(Object.entries(seen).filter(([h]) => live.has(h)));
}
