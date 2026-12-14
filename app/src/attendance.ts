// Kepler attendance strings → numbers. Live 12-14: genelKatilim "%85.714" = attended / held so far,
// katilim "6 / 21 (%28.6)" = attended / all hours of the term. So held = attended / rate.
export type Att = { rate: number; attended: number; total: number; held: number; absent: number; left: number };

// shortcut: assumes İTÜ's common %70 attendance rule (30% of term hours may be missed); some courses require more —
// upgrade if Kepler ever exposes the per-course limit.
export const MIN_RATE = 70;

export function attendance(genelKatilim: string | null | undefined, katilim: string | null | undefined): Att | null {
  const rate = parseFloat((genelKatilim ?? '').replace('%', '').replace(',', '.'));
  const m = /(\d+)\s*\/\s*(\d+)/.exec(katilim ?? '');
  if (!Number.isFinite(rate) || !m) return null;
  const attended = +m[1], total = +m[2];
  const held = rate > 0 ? Math.round(attended / (rate / 100)) : attended; // rate 0 with 0 attended: nothing held yet
  const absent = Math.max(0, held - attended);
  return { rate, attended, total, held, absent, left: Math.floor(total * (1 - MIN_RATE / 100)) - absent };
}
