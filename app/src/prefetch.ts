// Start slow loads when the app opens, not when their tab is first tapped. A screen's first load takes the
// in-flight promise (once); pull-to-refresh fetches fresh. Failures aren't kept, so the screen just retries.
const inflight = new Map<string, Promise<unknown>>();

export function prefetch<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const p = fn();
  inflight.set(key, p);
  p.catch(() => inflight.delete(key));
  return p;
}

export function take<T>(key: string): Promise<T> | undefined {
  const p = inflight.get(key) as Promise<T> | undefined;
  inflight.delete(key);
  return p;
}
