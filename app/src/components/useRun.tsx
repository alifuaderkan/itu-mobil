import { useState } from 'react';
import { Snackbar } from 'react-native-paper';

// File actions: show progress, surface errors instead of failing silently.
export function useRun() {
  const [toast, setToast] = useState<string | null>(null);
  const run = async (label: string, fn: () => Promise<void>, busy = 'indiriliyor…', done?: string) => {
    setToast(`${label} ${busy}`);
    try { await fn(); setToast(done ?? null); } catch (e: any) { setToast(e?.message ?? 'İşlem başarısız'); }
  };
  const snackbar = (
    <Snackbar visible={!!toast} onDismiss={() => setToast(null)} duration={toast?.endsWith('…') ? 60000 : 4000}>{toast}</Snackbar>
  );
  return { run, snackbar };
}
