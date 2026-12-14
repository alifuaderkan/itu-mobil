import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BarSpace } from './Header';
import Animated from 'react-native-reanimated';
import { contentIn } from './Motion';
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
  const loaded = useRef(false); // fade the content in once, when the first load lands; refreshes don't re-animate
  if (!state.loading) loaded.current = true;
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={state.loading} onRefresh={state.reload} />}>
      {state.error && <Banner visible actions={[{ label: 'Tekrar dene', onPress: state.reload }]}>{state.error}</Banner>}
      <Animated.View key={loaded.current ? 'ready' : 'loading'} entering={loaded.current ? contentIn : undefined}>{children}</Animated.View>
      {!!empty && !state.error && <Text style={styles.pad}>{state.loading ? 'Yükleniyor…' : empty}</Text>}
      <BarSpace />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ pad: { padding: 24, textAlign: 'center', opacity: 0.7 } });
