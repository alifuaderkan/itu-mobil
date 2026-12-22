import Animated, { Easing, FadeIn, FadeInDown, FadeOut, Keyframe, LinearTransition } from 'react-native-reanimated';
import { Children, type ComponentProps, createContext, isValidElement, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated as RNAnimated, BackHandler, Dimensions, Keyboard, KeyboardAvoidingView, Linking, Pressable as RNPressable, RefreshControl as RNRefreshControl, Easing as RNEasing, ScrollView, StyleProp, StyleSheet, TextStyle, useWindowDimensions, View, ViewStyle } from 'react-native';
import { Appbar, Button, Card, Dialog, Icon, IconButton, List, Portal, ProgressBar, Snackbar, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { humanError, splitLinks } from './logic';
export { humanError };
import { WebView, type WebViewProps } from 'react-native-webview';
import { fresh, swr, UA } from './api';
import { createMaterial3Theme, type Material3Scheme } from '@pchmn/expo-material3-theme';
import { useNetworkState } from 'expo-network';
import * as Haptics from 'expo-haptics';
import { argbFromHex, Blend, hexFromArgb } from '@material/material-color-utilities';

// ─── Haptics ───────────────────────────────────────────────────────────────────────────────────────────
// System haptic constants through View.performHapticFeedback: tuned per device by the vendor and silenced by the
// user's "touch feedback" setting. One vocabulary, so the same gesture always feels the same:
//   tap (any press, released) · select (tabs, chips, picked item) · toggle (switches) · confirm / reject (outcomes) · long · refresh.
// Every Paper TouchableRipple press fires `tap` through patches/react-native-paper+*.patch (globalThis.__haptic); a more
// specific buzz inside the same handler wins because `tap` yields to anything fired in the last 80 ms.
const HA = Haptics.AndroidHaptics;
let hapticsOn = true, lastBuzz = 0;
export const setHaptics = (on: boolean) => { hapticsOn = on; };
function buzz(t: Haptics.AndroidHaptics, yieldMs = 0) {
  const now = Date.now();
  if (!hapticsOn || now - lastBuzz < yieldMs) return;
  lastBuzz = now;
  Haptics.performAndroidHapticsAsync(t).catch(() => {});
}
export const haptic = {
  tap: () => buzz(HA.Virtual_Key, 80),
  select: () => buzz(HA.Segment_Tick),
  toggle: (on: boolean) => buzz(on ? HA.Toggle_On : HA.Toggle_Off),
  confirm: () => buzz(HA.Confirm),
  reject: () => buzz(HA.Reject),
  long: () => buzz(HA.Long_Press),
  refresh: () => buzz(HA.Gesture_End),
};
(globalThis as any).__haptic = (k: 'tap' | 'long') => haptic[k === 'long' ? 'long' : 'tap']();

// Drop-ins for the RN components that don't go through Paper's TouchableRipple.
export function Pressable(p: ComponentProps<typeof RNPressable>) {
  return <RNPressable {...p} onPress={p.onPress && ((e) => { p.onPress!(e); haptic.tap(); })}
    onLongPress={p.onLongPress && ((e) => { haptic.long(); p.onLongPress!(e); })} />;
}
export function RefreshControl(p: ComponentProps<typeof RNRefreshControl>) {
  return <RNRefreshControl {...p} onRefresh={p.onRefresh && (() => { haptic.refresh(); p.onRefresh!(); })} />;
}

// ─── Motion ──────────────────────────────────────────────────────────────────────────────────────────────
// AOSP motion. Activity transitions follow Android 14's frameworks/base/core/res/res/anim/activity_{open,close}_enter.xml:
// the incoming window shifts 10% of the width on the emphasized curve over 450 ms and fades in early.
// Only the incoming screen animates: the outgoing one is already unmounted, so there's no z-order to fight.
// Reanimated skips all of this when the phone's "Remove animations" setting is on (ReduceMotion.System).
export const EMPHASIZED = Easing.bezier(0.2, 0, 0, 1);
// Same curve for Paper's own (RN Animated) transitions, e.g. the bottom-bar scene switch.
export const EMPHASIZED_RN = RNEasing.bezier(0.2, 0, 0, 1);
const DURATION = 450;

export function screenEnter(back = false) {
  const dx = Dimensions.get('window').width * 0.1 * (back ? -1 : 1);
  return new Keyframe({
    0: { opacity: 0, transform: [{ translateX: dx }] },
    30: { opacity: 1, easing: Easing.linear },
    100: { transform: [{ translateX: 0 }], easing: EMPHASIZED },
  }).duration(DURATION);
}

// Content arriving inside a screen (first load, an expanded row): AOSP's short fade.
export const contentIn = FadeIn.duration(200).easing(EMPHASIZED);

// Paper indents accordion rows that have no left/right of their own. Copying those props onto the wrapper keeps
// Paper's decision (and the indent style it passes) exactly as it was without the animation.
function Fade({ style, children }: { style?: StyleProp<ViewStyle>; left?: unknown; right?: unknown; children: ReactNode }) {
  return <Animated.View entering={contentIn} style={style}>{children}</Animated.View>;
}

// List.Accordion whose rows fade in when it opens. Drop-in replacement.
const transparentBg = { colors: { background: 'transparent' } }; // the surrounding ListGroup tile shows through
// flush: rows keep the full width (Paper would indent them 40dp); for nested lists like the file explorer.
export function Accordion({ children, flush, ...props }: ComponentProps<typeof List.Accordion> & { flush?: boolean }) {
  return (
    <List.Accordion theme={transparentBg} {...props}>
      {/* Long lists skip the per-row fade: dozens of simultaneous entering animations drop frames. */}
      {Children.count(children) > 12 ? children : Children.map(children, (c) => isValidElement<{ left?: unknown; right?: unknown }>(c)
        ? <Fade left={flush || c.props.left} right={c.props.right}>{c}</Fade> : c)}
    </List.Accordion>
  );
}

// ─── Header ──────────────────────────────────────────────────────────────────────────────────────────────
export const DrawerCtx = createContext<() => void>(() => {});
// Set for modules opened from "Tüm hizmetler" (not in the bottom bar): the header then shows a back arrow, so leaving
// doesn't depend on knowing the system back gesture.
export const BackCtx = createContext<(() => void) | null>(null);
// Icon + accent hue of the module being rendered (set by MainTabs); shown at the header's top-left.
export const ModuleIcon = createContext<{ icon: string; hue: Hue } | undefined>(undefined);

// ─── Hues ────────────────────────────────────────────────────────────────────────────────────────────────
// Expressive accents: one hue per module (like Android 16 Settings icons). Each seed is harmonized toward the current
// primary (Material You wallpaper color or ITU blue; shifts hue ≤15°, so orange stays orange) and becomes a full M3
// palette with color fidelity (containers keep the seed's saturation; on-colors stay legible in light and dark).
const SEEDS = { blue: '#1E88E5', teal: '#00897B', green: '#43A047', amber: '#FFB300', orange: '#F4511E', red: '#E53935', pink: '#D81B60', purple: '#8E24AA', indigo: '#3949AB' };
export type Hue = keyof typeof SEEDS;
type Pal = Record<Hue, { light: Material3Scheme; dark: Material3Scheme }>;
const PALS = new Map<string, Pal>(); // per source color: light and dark primary of each palette the user tries
function palette(source: string) {
  let p = PALS.get(source);
  if (!p) {
    // Light keeps the seed's saturation (fidelity); dark uses standard M3 tones, since fidelity containers glare on dark
    // surfaces (the orange deadline tile and food chips were near-neon at night).
    p = Object.fromEntries(Object.entries(SEEDS).map(([k, s]) => {
      const seed = hexFromArgb(Blend.harmonize(argbFromHex(s), argbFromHex(source)));
      return [k, { light: createMaterial3Theme(seed, { colorFidelity: true }).light, dark: createMaterial3Theme(seed).dark }];
    })) as Pal;
    PALS.set(source, p);
  }
  return p;
}
export const hueOf = (h: Hue, t: { dark: boolean; colors: { primary: string } }) => palette(t.colors.primary)[h][t.dark ? 'dark' : 'light'];
// Alternate playful skin (cat), the "Kedi modu" setting.
export const Kitty = createContext(false);

export function useHue(h: Hue) { return hueOf(h, useTheme()); }
// Height the floating bottom bar covers; scroll views end with <BarSpace /> so their last rows clear it. 0 off the bar.
export const BarInset = createContext(0);
export function BarSpace() { return <View style={{ height: useContext(BarInset) }} />; }

// Expressive header: module icon in a squircle of the module's hue, big bold title; extra actions in children, menu last (opens the "Tüm hizmetler" sheet).
export function Header({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  const openDrawer = useContext(DrawerCtx);
  const mod = useContext(ModuleIcon);
  const t = useTheme(), c = t.colors;
  const h = mod && hueOf(mod.hue, t);
  const kitty = useContext(Kitty);
  const insets = useSafeAreaInsets();
  const back = useContext(BackCtx);
  return (
    <View style={{ backgroundColor: c.background }}>
    <View style={[styles.head, { paddingTop: insets.top + 8 }, back && styles.headBack]}>
      {back && <IconButton icon="arrow-left" onPress={back} accessibilityLabel="Geri" style={styles.back} />}
      {kitty && <View style={styles.mark} pointerEvents="none"><Icon source="paw" size={96} color={c.primary} /></View>}
      {mod && h && <View style={[styles.badge, { backgroundColor: h.primaryContainer }]}><List.Icon icon={mod.icon} color={h.onPrimaryContainer} />
        {kitty && <View style={[styles.ear, { backgroundColor: c.background }]}><Icon source="cat" size={16} color={h.primary} /></View>}</View>}
      <View style={styles.titles}>
        <Text style={[styles.title, { color: c.onBackground }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} accessibilityRole="header">{title}</Text>
        {!!subtitle && <Text variant="labelLarge" numberOfLines={1} style={{ color: c.onSurfaceVariant }}>{subtitle}</Text>}
      </View>
      {children}
      <IconButton icon={kitty ? 'cat' : 'menu'} mode="contained-tonal" onPress={openDrawer} accessibilityLabel="Tüm hizmetler" hitSlop={4} style={styles.menu} />
    </View>
    <Offline />
    </View>
  );
}

// ─── Offline ─────────────────────────────────────────────────────────────────────────────────────────────
// Thin strip under the header while the phone has no internet: screens keep showing the cached copy (SWR), so say so
// instead of letting old data pass as fresh. Animates in and out; screen readers announce it.
export function Offline() {
  const n = useNetworkState(), c = useTheme().colors;
  if (n.isConnected !== false && n.isInternetReachable !== false) return null;
  return (
    <Animated.View entering={contentIn} exiting={FadeOut.duration(150)} accessibilityLiveRegion="polite"
      style={[styles.offline, { backgroundColor: c.secondaryContainer }]}>
      <Icon source="cloud-off-outline" size={16} color={c.onSecondaryContainer} />
      <Text variant="labelMedium" style={{ color: c.onSecondaryContainer }}>Çevrimdışısın · kayıtlı veriler gösteriliyor</Text>
    </Animated.View>
  );
}

// Android 16-style grouped list: rows in one tonal block, big outer corners, small inner ones, 2px gaps.
// Children keep their keys, so reordering slides (LinearTransition).
const slide = LinearTransition.duration(300).easing(EMPHASIZED);

// Diff animation for keyed lists: a row that shows up after the list was first drawn (fresh data differed from the cache)
// fades in from above, a row that disappears fades out, and the rest slide to their new places. Rows present at the first
// draw stay still. Used by ListGroup and the Ninova file lists, so every list in the app behaves the same.
const rowIn = FadeInDown.duration(350).easing(EMPHASIZED), rowOut = FadeOut.duration(220);
export function useRowFx(keys: string[]) {
  const known = useRef<Set<string> | null>(null);
  const sig = keys.join('\n'), prev = useRef(sig);
  const changed = prev.current !== sig;
  useEffect(() => { prev.current = sig; if (keys.length) known.current = new Set(keys); });
  return (k: string) => ({ entering: known.current && !known.current.has(k) ? rowIn : undefined, exiting: rowOut, layout: changed ? slide : undefined });
}

// A value whose characters roll when it changes (new balance, new GNO): the old character slides up out, the new one
// comes in from below. The first draw doesn't animate.
export function Roll({ children, style, variant }: { children: string | number; style?: StyleProp<TextStyle>; variant?: ComponentProps<typeof Text>['variant'] }) {
  const theme = useTheme();
  const shown = useRef(false);
  useEffect(() => { shown.current = true; }, []);
  const size = (StyleSheet.flatten(style)?.fontSize ?? (variant && (theme.fonts as any)[variant]?.fontSize) ?? 16) as number;
  const [inK, outK] = useMemo(() => [
    new Keyframe({ 0: { opacity: 0, transform: [{ translateY: size }] }, 100: { opacity: 1, transform: [{ translateY: 0 }], easing: EMPHASIZED } }).duration(450),
    new Keyframe({ 0: { opacity: 1, transform: [{ translateY: 0 }] }, 100: { opacity: 0, transform: [{ translateY: -size }], easing: EMPHASIZED } }).duration(450),
  ], [size]);
  const chars = String(children).split('');
  return (
    <View style={styles.roll} accessible accessibilityLabel={String(children)}>
      {chars.map((ch, i) => (
        // keyed from the right, so the units digit stays the units digit when a number grows
        <View key={chars.length - i} style={styles.rollChar}>
          <Text variant={variant} style={[style, styles.tab, { opacity: 0 }]}>{ch}</Text>
          <Animated.View key={ch} entering={shown.current ? inK : undefined} exiting={outK} style={StyleSheet.absoluteFill}>
            <Text variant={variant} style={[style, styles.tab]}>{ch}</Text>
          </Animated.View>
        </View>
      ))}
    </View>
  );
}
// reorder: rows slide when their order changes. Off by default: a layout animation per row made long lists (files, grades)
// stutter on every re-render.
export function ListGroup({ title, children, reorder }: { title?: string; children: ReactNode; reorder?: boolean }) {
  const { colors: c } = useTheme();
  const kitty = useContext(Kitty);
  const rows = Children.toArray(children).filter(isValidElement);
  const fx = useRowFx(rows.map((r) => String(r.key)));
  return (
    <View style={styles.group}>
      {!!title && <Text variant="labelLarge" style={[styles.groupTitle, { color: c.primary }]}>{kitty ? '🐾 ' : ''}{title}</Text>}
      {rows.map((r, i) => (
        <Animated.View key={r.key} {...fx(String(r.key))} layout={reorder ? slide : fx(String(r.key)).layout} style={[styles.row, { backgroundColor: c.elevation.level1 },
          i === 0 && styles.first, i === rows.length - 1 && styles.last]}>{r}</Animated.View>
      ))}
    </View>
  );
}

const BIG = 16, SMALL = 4;
const styles = StyleSheet.create({
  roll: { flexDirection: 'row' }, rollChar: { overflow: 'hidden' }, tab: { fontVariant: ['tabular-nums'] },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  badge: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  titles: { flex: 1 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.3 },
  menu: { margin: 0, borderRadius: 12 },
  headBack: { paddingLeft: 4, gap: 8 },
  back: { margin: 0 },
  mark: { position: 'absolute', right: 56, bottom: -18, opacity: 0.07, transform: [{ rotate: '-20deg' }] },
  ear: { position: 'absolute', right: -6, bottom: -6, borderRadius: 12, padding: 3 },
  offline: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  group: { marginHorizontal: 16, marginTop: 8, marginBottom: 12, gap: 2 },
  groupTitle: { paddingHorizontal: 8, paddingBottom: 6 },
  row: { borderRadius: SMALL, overflow: 'hidden' },
  first: { borderTopLeftRadius: BIG, borderTopRightRadius: BIG },
  last: { borderBottomLeftRadius: BIG, borderBottomRightRadius: BIG },
});

// ─── Tone ────────────────────────────────────────────────────────────────────────────────────────────────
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
export function Pill({ tone = 'info', children, big, style }: { tone?: Tone; children: ReactNode; big?: boolean; style?: StyleProp<ViewStyle> }) {
  const color = useTone()(tone);
  return (
    <View style={[toneStyles.pill, big && toneStyles.big, style]}>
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
    <View style={[toneStyles.track, { backgroundColor: t.colors.surfaceVariant }]}>
      <View style={[toneStyles.fill, { width: `${Math.max(0, Math.min(1, value)) * 100}%`, backgroundColor: color }]} />
      {marker != null && <View style={[toneStyles.marker, { left: `${marker * 100}%`, backgroundColor: t.colors.onSurface }]} />}
    </View>
  );
}

// Big-number summary card in the secondary container color (same look as Kepler's GNO card).
export function Hero({ icon, title, value, suffix, side, onPress, hint, children }: {
  icon: string; title: string; value: ReactNode; suffix?: string; side?: { label: string; value: ReactNode };
  onPress?: () => void; hint?: string; children?: ReactNode;
}) {
  const t = useTheme();
  const fg = t.colors.onSecondaryContainer;
  return (
    <Card mode="contained" style={{ backgroundColor: t.colors.secondaryContainer }} onPress={onPress} accessibilityHint={hint}>
      <Card.Content style={toneStyles.hero}>
        <View style={toneStyles.heroHead}><Icon source={icon} size={22} color={fg} /><Text variant="titleMedium" style={{ color: fg }}>{title}</Text></View>
        <View style={toneStyles.heroRow}>
          <View style={toneStyles.heroValue}>
            {typeof value === 'string' || typeof value === 'number' ? <Roll variant="displayMedium" style={{ color: fg }}>{value}</Roll> : <Text variant="displayMedium" style={{ color: fg }}>{value}</Text>}
            {!!suffix && <Text variant="titleMedium" style={{ color: fg, opacity: 0.7 }}>{suffix}</Text>}
          </View>
          {side && (
            <View style={toneStyles.side}>
              <Text variant="labelMedium" style={{ color: fg, opacity: 0.8 }}>{side.label}</Text>
              {typeof side.value === 'string' || typeof side.value === 'number' ? <Roll variant="headlineSmall" style={{ color: fg }}>{side.value}</Roll> : <Text variant="headlineSmall" style={{ color: fg }}>{side.value}</Text>}
            </View>
          )}
        </View>
        {children}
      </Card.Content>
    </Card>
  );
}

const toneStyles = StyleSheet.create({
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

// ─── LinkText ────────────────────────────────────────────────────────────────────────────────────────────
// Body text with tappable links (see splitLinks).

export function LinkText({ children, style }: { children: string; style?: StyleProp<TextStyle> }) {
  const theme = useTheme();
  return (
    <Text selectable style={style}>
      {splitLinks(children).map((p, i) => p.href
        ? <Text key={i} style={{ color: theme.colors.primary, textDecorationLine: 'underline' }} onPress={() => Linking.openURL(p.href!).catch(() => {})}>{p.text}</Text>
        : p.text)}
    </Text>
  );
}

// ─── Lazy ────────────────────────────────────────────────────────────────────────────────────────────────
// Accordion that loads its rows the first time it's opened.
export function Lazy<T>({ title, description, icon, header, load, render, empty = 'Boş.', flush }: {
  flush?: boolean; title: string; description?: string; icon?: string; empty?: string; header?: ReactNode; // header: shown above the rows when open
  load: () => Promise<T[]>; render: (x: T, i: number) => ReactNode;
}) {
  const [rows, setRows] = useState<T[] | string | null>(null);
  const loaded = useRef(false);
  loaded.current = Array.isArray(rows);
  useEffect(() => { // background refresh landed: swap the rows in place (new ones animate, see FileList)
    const f = () => { if (loaded.current) load().then(setRows, () => {}); };
    swr.listeners.add(f);
    return () => { swr.listeners.delete(f); };
  }, []);
  const get = () => load().then(setRows, (e) => setRows(humanError(e)));
  return (
    <Accordion flush={flush} title={title} description={description} left={icon ? (p) => <List.Icon {...p} icon={icon} /> : undefined}
      onPress={() => rows === null && get()}>
      {header}
      {rows === null ? <View style={lazyStyles.pad}><Placeholder lines={2} /></View>
        : typeof rows === 'string' ? (
          <View style={lazyStyles.err}><Text style={lazyStyles.msg}>{rows}</Text><Button compact icon="refresh" onPress={() => { setRows(null); get(); }}>Tekrar dene</Button></View>)
        : rows.length ? rows.map(render) : <Text style={[lazyStyles.pad, lazyStyles.msg]}>{empty}</Text>}
    </Accordion>
  );
}

const lazyStyles = StyleSheet.create({ pad: { padding: 16 }, msg: { textAlign: 'center', opacity: 0.7 }, err: { padding: 16, alignItems: 'center', gap: 8 } });

// ─── WebModal ────────────────────────────────────────────────────────────────────────────────────────────
// Full-screen in-app browser. Shares the native cookie store with fetch, so ITU sessions opened by the app carry over.
// Rendered in a Paper Portal, not an RN <Modal>: on Android a Modal is a separate window that doesn't resize for the
// keyboard, which left the bank's card form cut off with a blank area below (12-14).
// Downloads are disabled natively (patches/react-native-webview+*.patch): Kampüs Kart's hidden privacy-PDF iframe
// otherwise lands in Downloads on every page load.
export function WebModal({ title, source, onClose, onNavigate, inject, onLink }: {
  title: string; source: WebViewProps['source'] | null; onClose: () => void; onNavigate?: (url: string) => boolean | void;
  onLink?: (url: string) => void; // set: the page is static content (scripts off); tapped links go here instead of navigating
  inject?: string; // JS run on every page before its content loads
}) {
  const theme = useTheme();
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (!source) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => sub.remove();
  }, [source, onClose]);
  if (!source) return null;
  // Static page mode (onLink): internal loads pass, every tapped link is handed to the caller instead of navigating the WebView.
  const linkProps: object = onLink ? { onShouldStartLoadWithRequest: (r: { url: string }) => { if (/^(about:blank|https:\/\/localhost\/?)$/.test(r.url)) return true; onLink(r.url); return false; } } : {};
  return (
    <Portal>
      <Animated.View entering={screenEnter()} style={StyleSheet.absoluteFill}>
      <KeyboardAvoidingView style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.background }]}
        behavior="padding">
        <Appbar.Header elevated>
          <Appbar.Action icon="close" onPress={onClose} accessibilityLabel="Kapat" />
          <Appbar.Content title={title} />
        </Appbar.Header>
        {progress < 1 && <ProgressBar progress={progress} />}
        <WebView source={source} userAgent={UA} sharedCookiesEnabled thirdPartyCookiesEnabled startInLoadingState
          injectedJavaScriptBeforeContentLoaded={inject} injectedJavaScriptBeforeContentLoadedForMainFrameOnly
          javaScriptEnabled={!onLink} {...linkProps}
          style={{ flex: 1 }} onLoadProgress={(e) => setProgress(e.nativeEvent.progress)}
          onNavigationStateChange={(s) => { if (onNavigate?.(s.url)) onClose(); }} />
      </KeyboardAvoidingView>
      </Animated.View>
    </Portal>
  );
}

// ─── LeafletMap ──────────────────────────────────────────────────────────────────────────────────────────
// OpenStreetMap via Leaflet in a WebView: no Google Maps API key needed in the release APK (react-native-maps needs one).
export type Pin = { lat: number; lng: number; title: string; subtitle?: string; color?: string };

const html = (dark: boolean, center: [number, number], zoom: number, accent: string) => `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>
<style>html,body,#m{height:100%;margin:0;background:${dark ? '#1c1b1f' : '#eee'}}
${dark ? '.leaflet-tile{filter:invert(1) hue-rotate(180deg) brightness(.9) contrast(.9)}' : ''}
.pin{width:14px;height:14px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 3px #0008}
.leaflet-popup-content{font:14px sans-serif}.go{color:${accent};margin-top:4px}</style></head>
<body><div id="m"></div><script>
var map = L.map('m', { zoomControl: false }).setView(${JSON.stringify(center)}, ${zoom});
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
var layer = L.layerGroup().addTo(map), line = null, marks = [];
window.setLine = function (pts) {
  if (line) line.remove();
  line = L.polyline(pts, { color: '${accent}', weight: 4, opacity: 0.45, interactive: false }).addTo(map);
};
window.setPins = function (pins) {
  // same pin count: move the markers in place (keeps an open popup through the 2 s glide updates)
  if (marks.length === pins.length) {
    pins.forEach(function (p, i) {
      marks[i].setLatLng([p.lat, p.lng]);
      var c = marks[i].getPopup().getContent(); c.children[0].textContent = p.title; c.children[1].textContent = p.subtitle || '';
    });
    return;
  }
  layer.clearLayers(); marks = [];
  pins.forEach(function (p, i) {
    var icon = L.divIcon({ className: '', html: '<div class="pin" style="background:' + (p.color || '${accent}') + '"></div>', iconSize: [18, 18] });
    var el = document.createElement('div');
    el.innerHTML = '<b></b><div></div><div class="go">Yol tarifi ›</div>';
    el.children[0].textContent = p.title; el.children[1].textContent = p.subtitle || '';
    el.querySelector('.go').onclick = function () { window.ReactNativeWebView.postMessage(String(i)); };
    marks.push(L.marker([p.lat, p.lng], { icon: icon }).bindPopup(el).addTo(layer));
  });
};
window.ReactNativeWebView.postMessage('ready');
</script></body></html>`;

export function LeafletMap({ pins, line, center, zoom = 15, style, onOpen }: {
  pins: Pin[]; line?: [number, number][]; center: [number, number]; zoom?: number; style?: StyleProp<ViewStyle>; onOpen?: (p: Pin) => void;
}) {
  const ref = useRef<any>(null); // WebView's generic ref type doesn't resolve here
  const { dark, colors } = useTheme();
  const source = useMemo(() => ({ html: html(dark, center, zoom, colors.primary), baseUrl: 'https://localhost/' }), [dark, colors.primary]);
  const push = () => ref.current?.injectJavaScript(`window.setPins && window.setPins(${JSON.stringify(pins)}); true;`);
  const pushLine = () => line && ref.current?.injectJavaScript(`window.setLine && window.setLine(${JSON.stringify(line)}); true;`);
  useEffect(push, [pins]);
  useEffect(pushLine, [line]);
  return (
    <WebView ref={ref} style={style} source={source} originWhitelist={['*']}
      onMessage={(e) => { const d = e.nativeEvent.data; if (d === 'ready') { pushLine(); push(); } else onOpen?.(pins[+d]); }} />
  );
}

// Re-runs a screen's own loader silently (no spinner) whenever a background refresh found newer cached data.
export type LoadMode = 'force' | 'quiet' | undefined;
export function useQuiet(load: (mode?: LoadMode) => unknown) {
  useEffect(() => {
    const f = () => { load('quiet'); };
    swr.listeners.add(f);
    return () => { swr.listeners.delete(f); };
  }, [load]);
}

// ─── useLoad ─────────────────────────────────────────────────────────────────────────────────────────────
// Load-once data with pull-to-refresh and an error banner.
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async (force?: boolean) => {
    setLoading(true); setError(null);
    try { setData(await fresh(force === true, fn)); } catch (e) { setError(humanError(e)); }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  // A background refresh found newer data: re-read from the cache without any spinner.
  useEffect(() => {
    const f = () => { fn().then(setData, () => {}); };
    swr.listeners.add(f);
    return () => { swr.listeners.delete(f); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, loading, error, reload };
}

export function LoadScroll({ state, empty, children }: {
  state: { loading: boolean; error: string | null; reload: (force?: boolean) => void }; empty?: string | false; children?: ReactNode;
}) {
  const loaded = useRef(false); // fade the content in once, when the first load lands; refreshes don't re-animate
  if (!state.loading) loaded.current = true;
  return (
    // Edge-to-edge (RN 0.88) Android no longer shrinks the window for the keyboard; padding lifts the list above it so
    // focused inputs (GPA rows, searches) can scroll into view. It only pads the overlap, so a resized window isn't doubled.
    <KeyboardAvoidingView style={useLoadStyles.flex} behavior="padding">
    <ScrollView refreshControl={<RefreshControl refreshing={state.loading} onRefresh={() => state.reload(true)} />} keyboardShouldPersistTaps="handled">
      {state.error && <ErrorCard message={state.error} onRetry={state.reload} />}
      {state.loading && !loaded.current ? <Skeleton /> : (
        <Animated.View key={loaded.current ? 'ready' : 'loading'} entering={loaded.current ? contentIn : undefined}>{children}</Animated.View>
      )}
      {!!empty && !state.error && !state.loading && <EmptyState text={empty} />}
      <BarSpace />
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

// Shared shimmer: a slow opacity pulse on the native driver.
function usePulse() {
  const v = useRef(new RNAnimated.Value(0.45)).current;
  useEffect(() => {
    const loop = RNAnimated.loop(RNAnimated.sequence([
      RNAnimated.timing(v, { toValue: 1, duration: 700, easing: RNEasing.inOut(RNEasing.ease), useNativeDriver: true }),
      RNAnimated.timing(v, { toValue: 0.45, duration: 700, easing: RNEasing.inOut(RNEasing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return v;
}

// Inline loading placeholder for small blocks (home cards, accordions): text-shaped bars instead of "Yükleniyor…".
export function Placeholder({ lines = 2, color }: { lines?: number; color?: string }) {
  const t = useTheme(), v = usePulse();
  return (
    <RNAnimated.View style={[useLoadStyles.lines, { opacity: v }]} accessible accessibilityLabel="Yükleniyor">
      {Array.from({ length: lines }, (_, i) => (
        <View key={i} style={[useLoadStyles.line, { width: i === lines - 1 && lines > 1 ? '55%' : '85%', backgroundColor: color ?? t.colors.onSurfaceVariant }]} />
      ))}
    </RNAnimated.View>
  );
}

// Loading placeholder: card-shaped blocks that pulse (shimmer) until the first load lands.
function Skeleton({ rows = 4 }: { rows?: number }) {
  const t = useTheme();
  const v = usePulse();
  const bar = (w: string, h = 12) => <View style={{ width: w as `${number}%`, height: h, borderRadius: 6, backgroundColor: t.colors.onSurfaceVariant, opacity: 0.18 }} />;
  return (
    <RNAnimated.View style={[useLoadStyles.skel, { opacity: v }]}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[useLoadStyles.skelRow, { backgroundColor: t.colors.elevation.level1 }]}>
          <View style={[useLoadStyles.skelIcon, { backgroundColor: t.colors.onSurfaceVariant, opacity: 0.18 }]} />
          <View style={useLoadStyles.skelText}>{bar('70%', 14)}{bar('100%')}{bar('40%')}</View>
        </View>
      ))}
    </RNAnimated.View>
  );
}

function ErrorCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useTheme();
  useEffect(() => { haptic.reject(); }, [message]);
  return (
    <Card mode="contained" style={[useLoadStyles.card, { backgroundColor: t.colors.errorContainer }]} accessibilityRole="alert">
      <Card.Content style={useLoadStyles.cardIn}>
        <Icon source="cloud-alert-outline" size={36} color={t.colors.onErrorContainer} />
        <Text variant="bodyMedium" style={{ color: t.colors.onErrorContainer, textAlign: 'center' }}>{message}</Text>
        <Button mode="contained-tonal" icon="refresh" onPress={onRetry}>Tekrar dene</Button>
      </Card.Content>
    </Card>
  );
}

function EmptyState({ text }: { text: string }) {
  const t = useTheme();
  return (
    <View style={useLoadStyles.empty}>
      <Icon source="tray-remove" size={40} color={t.colors.onSurfaceVariant} />
      <Text variant="bodyMedium" style={{ color: t.colors.onSurfaceVariant, textAlign: 'center' }}>{text}</Text>
    </View>
  );
}

const useLoadStyles = StyleSheet.create({
  flex: { flex: 1 },
  skel: { gap: 8, paddingHorizontal: 12, paddingTop: 8 },
  skelRow: { flexDirection: 'row', gap: 14, padding: 16, borderRadius: 16, alignItems: 'center' },
  skelIcon: { width: 44, height: 44, borderRadius: 14 },
  skelText: { flex: 1, gap: 8 },
  lines: { gap: 8, paddingVertical: 4 },
  line: { height: 12, borderRadius: 6, opacity: 0.18 },
  card: { marginHorizontal: 12, marginVertical: 8, borderRadius: 16 },
  cardIn: { alignItems: 'center', gap: 12, paddingVertical: 8 },
  empty: { alignItems: 'center', gap: 12, padding: 32 },
});

// ─── useRun ──────────────────────────────────────────────────────────────────────────────────────────────
// File actions: show progress, surface errors instead of failing silently.
export function useRun() {
  const [toast, setToast] = useState<string | null>(null);
  const bar = useContext(BarInset); // the floating bottom bar would cover a bottom Snackbar
  const run = async (label: string, fn: () => Promise<void>, busy = 'indiriliyor…', done?: string) => {
    setToast(`${label} ${busy}`);
    try { await fn(); setToast(done ?? null); if (done) haptic.confirm(); } catch (e) { setToast(humanError(e) || 'İşlem başarısız'); haptic.reject(); }
  };
  const snackbar = (
    <Snackbar visible={!!toast} wrapperStyle={{ bottom: bar }} onDismiss={() => setToast(null)} duration={toast?.endsWith('…') ? 60000 : 4000}>{toast}</Snackbar>
  );
  return { run, snackbar };
}

// Paper Dialog that stays above the keyboard. Edge-to-edge Android never resizes the window, and Portal content sits
// outside any KeyboardAvoidingView, so lift it by the keyboard height and cap its height to what is left.
export function KbDialog({ style, ...p }: React.ComponentProps<typeof Dialog>) {
  const [kb, setKb] = useState(0), { height } = useWindowDimensions();
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', (e) => setKb(e.endCoordinates.height)), b = Keyboard.addListener('keyboardDidHide', () => setKb(0));
    return () => { a.remove(); b.remove(); };
  }, []);
  return <Dialog {...p} style={[style, { marginBottom: kb, maxHeight: height - kb - 48 }]} />;
}
KbDialog.Title = Dialog.Title; KbDialog.Content = Dialog.Content; KbDialog.ScrollArea = Dialog.ScrollArea; KbDialog.Actions = Dialog.Actions;
