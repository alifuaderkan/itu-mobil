import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { Banner, Text } from 'react-native-paper';

// Load-once data with pull-to-refresh and an error banner.
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    setLoading(true); setError(null);
    try { setData(await fn()); } catch (e: any) { setError(e?.message ?? 'Yüklenemedi'); }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { data, loading, error, reload };
}

export function LoadScroll({ state, empty, children }: {
  state: { loading: boolean; error: string | null; reload: () => void }; empty?: string | false; children?: ReactNode;
}) {
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={state.loading} onRefresh={state.reload} />}>
      {state.error && <Banner visible actions={[{ label: 'Tekrar dene', onPress: state.reload }]}>{state.error}</Banner>}
      {children}
      {!!empty && !state.error && <Text style={styles.pad}>{state.loading ? 'Yükleniyor…' : empty}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ pad: { padding: 24, textAlign: 'center', opacity: 0.7 } });
