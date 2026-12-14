import { Children, createContext, isValidElement, useContext, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton, List, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { EMPHASIZED } from './Motion';

export const DrawerCtx = createContext<() => void>(() => {});
// Icon of the module being rendered (set by MainTabs); shown at the header's top-left.
export const ModuleIcon = createContext<string | undefined>(undefined);
// Height the floating bottom bar covers; scroll views end with <BarSpace /> so their last rows clear it. 0 off the bar.
export const BarInset = createContext(0);
export function BarSpace() { return <View style={{ height: useContext(BarInset) }} />; }

// Expressive header: module icon in a tonal squircle, big bold title; extra actions in children, menu last (drawer opens right).
export default function Header({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  const openDrawer = useContext(DrawerCtx);
  const icon = useContext(ModuleIcon);
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.head, { paddingTop: insets.top + 8, backgroundColor: c.background }]}>
      {icon && <View style={[styles.badge, { backgroundColor: c.primaryContainer }]}><List.Icon icon={icon} color={c.onPrimaryContainer} /></View>}
      <View style={styles.titles}>
        <Text style={[styles.title, { color: c.onBackground }]} numberOfLines={1} accessibilityRole="header">{title}</Text>
        {!!subtitle && <Text variant="labelLarge" numberOfLines={1} style={{ color: c.onSurfaceVariant }}>{subtitle}</Text>}
      </View>
      {children}
      <IconButton icon="menu" mode="contained-tonal" onPress={openDrawer} accessibilityLabel="Menü" style={styles.menu} />
    </View>
  );
}

// Android 16-style grouped list: rows in one tonal block, big outer corners, small inner ones, 2px gaps.
// Children keep their keys, so reordering slides (LinearTransition).
const slide = LinearTransition.duration(300).easing(EMPHASIZED);
export function ListGroup({ title, children }: { title?: string; children: ReactNode }) {
  const { colors: c } = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.group}>
      {!!title && <Text variant="labelLarge" style={[styles.groupTitle, { color: c.primary }]}>{title}</Text>}
      {rows.map((r, i) => (
        <Animated.View key={r.key} layout={slide} style={[styles.row, { backgroundColor: c.elevation.level1 },
          i === 0 && styles.first, i === rows.length - 1 && styles.last]}>{r}</Animated.View>
      ))}
    </View>
  );
}

const BIG = 24, SMALL = 6;
const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  badge: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  titles: { flex: 1 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.3 },
  menu: { margin: 0, borderRadius: 16 },
  group: { marginHorizontal: 16, marginTop: 8, marginBottom: 12, gap: 2 },
  groupTitle: { paddingHorizontal: 8, paddingBottom: 6 },
  row: { borderRadius: SMALL, overflow: 'hidden' },
  first: { borderTopLeftRadius: BIG, borderTopRightRadius: BIG },
  last: { borderBottomLeftRadius: BIG, borderBottomRightRadius: BIG },
});
