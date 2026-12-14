import { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet } from 'react-native';
import { Drawer as DrawerLayout } from 'react-native-drawer-layout';
import { BottomNavigation, Drawer, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ituLive, pruneCache, type LoginSession } from '../api/client';
import { BarInset, DrawerCtx, ModuleIcon } from '../components/Header';
import { byKey, MODULES, type Ctx } from '../modules';
import { useSettings } from '../settings';
import { prefetch } from '../prefetch';
import { fetchKepler } from './GradesScreen';
import { setNotifications } from '../notify';
import { checkUpdate, cleanupApks, type Release } from '../update';
import UpdateDialog from '../components/UpdateDialog';
import Animated from 'react-native-reanimated';
import { EMPHASIZED_RN, screenEnter } from '../components/Motion';

const BAR_H = 80; // Paper's MD3 bar height without labels
const BAR_GAP = 12;

// Shell: swipe-in side drawer with every module + user-chosen bottom bar.
export default function MainTabs({ session, onSignOut }: { session: LoginSession; onSignOut: () => void }) {
  const { settings } = useSettings();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(settings.tabs[0] ?? 'home');
  const [unread, setUnread] = useState(0);
  const [gno, setGno] = useState<number | null>(null);
  // Start the slow loads now so the tabs open with data; the notification call also feeds the unread dot.
  useEffect(() => {
    prefetch('notif', () => ituLive.getNotifications()).then((r) => setUnread(r.CountUnread ?? 0), () => {});
    prefetch('ninova', () => ituLive.getNinovaFeed()).catch(() => {});
    prefetch('kepler', fetchKepler).then((r) => setGno(r.st?.genelNotOrtalamasi ?? null), () => {});
    pruneCache().catch(() => {});
  }, []);
  // Register the background check once per start (also records what's already there, so nothing old fires).
  useEffect(() => { setNotifications(settings.notify).catch(() => {}); }, []);
  const [update, setUpdate] = useState<Release | null>(null);
  useEffect(() => { cleanupApks(); checkUpdate().then(setUpdate, () => {}); }, []);

  const tabs = settings.tabs.filter((k) => byKey[k]);
  const routes = useMemo(() => tabs.map((k) => ({
    key: k, title: byKey[k].title, focusedIcon: byKey[k].iconActive ?? byKey[k].icon, unfocusedIcon: byKey[k].icon,
    badge: k === 'notif' && unread > 0,
  })), [tabs.join(), unread]);
  const tabIndex = tabs.indexOf(current);
  const [lastTab, setLastTab] = useState(tabs[0]);
  const back = useRef(false); // direction of the next screen change, for the AOSP open/close shift
  const go = (k: string) => { back.current = false; if (tabs.includes(current)) setLastTab(current); setCurrent(k); setOpen(false); };
  const ctx: Ctx = { session, setUnread, onSignOut, go, gno, unread };
  // Android back: close the drawer, or leave a drawer-only module for the last bottom tab.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (open) { setOpen(false); return true; }
      if (tabIndex < 0) { back.current = true; setCurrent(tabs.includes(lastTab) ? lastTab : tabs[0]); return true; }
      return false;
    });
    return () => sub.remove();
  }, [open, tabIndex, lastTab, tabs.join()]);

  return (
    <DrawerCtx.Provider value={() => setOpen(true)}>
      <DrawerLayout open={open} onOpen={() => setOpen(true)} onClose={() => setOpen(false)} drawerPosition="right" swipeEdgeWidth={48}
        drawerStyle={{ backgroundColor: theme.colors.surface, width: 300 }}
        renderDrawerContent={() => (
          <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom }}>
            <Text variant="titleMedium" style={styles.name}>{session.FirstName} {session.LastName}</Text>
            <Text variant="bodySmall" style={styles.unit}>{session.ITUNumber}</Text>
            <Drawer.Section showDivider={false}>
              {MODULES.map((m) => (
                <Drawer.Item key={m.key} label={m.title} icon={current === m.key ? m.iconActive ?? m.icon : m.icon}
                  active={current === m.key} onPress={() => go(m.key)}
                  right={m.key === 'notif' && unread ? () => <Text>{unread}</Text> : undefined} />
              ))}
            </Drawer.Section>
          </ScrollView>
        )}>
        {/* Bottom-bar switches animate inside BottomNavigation; leaving or entering the bar (drawer modules) re-keys this view. */}
        <Animated.View key={tabIndex >= 0 ? 'tabs' : current} entering={screenEnter(back.current)}
          style={[styles.flex, { backgroundColor: theme.colors.background }]}>
          {tabIndex >= 0 ? (
            <BottomNavigation navigationState={{ index: tabIndex, routes }} onIndexChange={(i) => setCurrent(tabs[i])}
              sceneAnimationEnabled sceneAnimationType="shifting" sceneAnimationEasing={EMPHASIZED_RN}
              // Expressive floating pill bar: inverse surface, icons only (labels stay as accessibility labels).
              labeled={false} safeAreaInsets={{ bottom: 0 }}
              // Absolute so screens scroll under it and only the pill itself is opaque; dark pill on light, raised surface on dark.
              barStyle={[styles.bar, { bottom: insets.bottom + BAR_GAP, borderColor: theme.colors.outlineVariant, backgroundColor: theme.dark ? theme.colors.surfaceVariant : theme.colors.inverseSurface }]}
              activeColor={theme.dark ? theme.colors.onSecondaryContainer : theme.colors.onPrimaryContainer}
              inactiveColor={theme.dark ? theme.colors.onSurfaceVariant : theme.colors.inverseOnSurface}
              activeIndicatorStyle={{ backgroundColor: theme.dark ? theme.colors.secondaryContainer : theme.colors.inversePrimary }}
              renderScene={({ route }) => <BarInset.Provider value={BAR_H + BAR_GAP * 2 + insets.bottom}><ModuleIcon.Provider value={byKey[route.key].iconActive ?? byKey[route.key].icon}>{byKey[route.key].render(ctx)}</ModuleIcon.Provider></BarInset.Provider>} />
          ) : <ModuleIcon.Provider value={byKey[current].iconActive ?? byKey[current].icon}>{byKey[current].render(ctx)}</ModuleIcon.Provider>}
        </Animated.View>
      </DrawerLayout>
      <UpdateDialog release={update} onClose={() => setUpdate(null)} />
    </DrawerCtx.Provider>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, // zIndex: Paper puts the focused scene at zIndex 1, which (Fabric stacking) covered the absolute bar and ate its taps.
  bar: { position: 'absolute', left: 16, right: 16, borderRadius: 40, overflow: 'hidden', zIndex: 2, elevation: 6, borderWidth: StyleSheet.hairlineWidth }, name: { paddingHorizontal: 28 }, unit: { paddingHorizontal: 28, paddingBottom: 12, opacity: 0.7 } });
