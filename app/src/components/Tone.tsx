import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card, Icon, Text, useTheme } from 'react-native-paper';

export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'muted';

// Status colors that work with dynamic (Material You) palettes: error comes from the theme, green/amber are fixed
// hues tuned per light/dark so they stay readable on any seed.
export function useTone() {
  const t = useTheme();
  const c: Record<Tone, string> = {
    ok: t.dark ? '#7BD88F' : '#1B7F3A',
    warn: t.dark ? '#F2B84B' : '#8A5A00',
    bad: t.colors.error,
    info: t.colors.primary,
    muted: t.colors.onSurfaceVariant,
  };
  return (tone: Tone) => c[tone];
}

// Rounded tonal label, like the letter-grade chips: tinted background, strong text.
export function Pill({ tone = 'info', children, big }: { tone?: Tone; children: ReactNode; big?: boolean }) {
  const color = useTone()(tone);
  return (
    <View style={[styles.pill, big && styles.big]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity: 0.16 }]} />
      <Text variant={big ? 'titleMedium' : 'labelLarge'} style={{ color, fontWeight: '700' }}>{children}</Text>
    </View>
  );
}

// Slim progress track with a tone color (Paper's ProgressBar can't take per-row colors cleanly on Android).
export function Meter({ value, tone = 'info', marker }: { value: number; tone?: Tone; marker?: number }) {
  const t = useTheme();
  const color = useTone()(tone);
  return (
    <View style={[styles.track, { backgroundColor: t.colors.surfaceVariant }]}>
      <View style={[styles.fill, { width: `${Math.max(0, Math.min(1, value)) * 100}%`, backgroundColor: color }]} />
      {marker != null && <View style={[styles.marker, { left: `${marker * 100}%`, backgroundColor: t.colors.onSurface }]} />}
    </View>
  );
}

// Big-number summary card in the secondary container color (same look as Kepler's GNO card).
export function Hero({ icon, title, value, suffix, side, children }: {
  icon: string; title: string; value: ReactNode; suffix?: string; side?: { label: string; value: ReactNode }; children?: ReactNode;
}) {
  const t = useTheme();
  const fg = t.colors.onSecondaryContainer;
  return (
    <Card mode="contained" style={{ backgroundColor: t.colors.secondaryContainer }}>
      <Card.Content style={styles.hero}>
        <View style={styles.heroHead}><Icon source={icon} size={22} color={fg} /><Text variant="titleMedium" style={{ color: fg }}>{title}</Text></View>
        <View style={styles.heroRow}>
          <View style={styles.heroValue}>
            <Text variant="displayMedium" style={{ color: fg }}>{value}</Text>
            {!!suffix && <Text variant="titleMedium" style={{ color: fg, opacity: 0.7 }}>{suffix}</Text>}
          </View>
          {side && (
            <View style={styles.side}>
              <Text variant="labelMedium" style={{ color: fg, opacity: 0.8 }}>{side.label}</Text>
              <Text variant="headlineSmall" style={{ color: fg }}>{side.value}</Text>
            </View>
          )}
        </View>
        {children}
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  pill: { overflow: 'hidden', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4, alignSelf: 'center', minWidth: 52, alignItems: 'center' },
  big: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  marker: { position: 'absolute', top: 0, bottom: 0, width: 2, opacity: 0.6 },
  hero: { gap: 10, paddingVertical: 6 },
  heroHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  heroValue: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  side: { alignItems: 'flex-end' },
});
