// API dates come as "/Date(ms)/".
export const parseDate = (v: string) => new Date(Number(/\d+/.exec(v ?? '')?.[0] ?? 0));

export const fmtDate = (v: string) =>
  parseDate(v).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

// Ninova text uses "\n\r\n" paragraph breaks.
export const cleanText = (s: string) => (s ?? '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
