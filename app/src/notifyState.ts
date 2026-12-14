// What the background check announces. Pure (no RN imports), tested by scripts/test-notify.mjs.
// Keys are "<source>:<id>" (n = ITU notifications, o = Ninova assignments, g = Kepler grades). Each source gets its own
// baseline the first time it loads, so a source that failed on the first run doesn't later announce everything it had.
export type Item = [key: string, title: string, body: string];
export type State = { seen: string[]; base?: string[] };

const src = (k: string) => k.split(':')[0];

export function diff(state: State | null, items: Item[], ok: string[]): { say: Item[]; next: State } {
  const seen = new Set(state?.seen ?? []);
  // State saved before per-source baselines: a source counts as baselined if any of its keys was recorded.
  const base = new Set(state?.base ?? [...seen].map(src));
  const say = items.filter(([k]) => !seen.has(k) && base.has(src(k)));
  for (const [k] of items) seen.add(k);
  return { say, next: { seen: [...seen].slice(-2000), base: [...new Set([...base, ...ok])] } };
}
