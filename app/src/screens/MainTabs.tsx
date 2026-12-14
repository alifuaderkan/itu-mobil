import { useEffect, useMemo, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { Drawer as DrawerLayout } from 'react-native-drawer-layout';
import { BottomNavigation, Drawer, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ituLive, pruneCache, type LoginSession } from '../api/client';
import { DrawerCtx } from '../components/Header';
import { byKey, MODULES, type Ctx } from '../modules';
import { useSettings } from '../settings';
import { prefetch } from '../prefetch';
import { fetchKepler } from './GradesScreen';
import { setNotifications } from '../notify';
import { checkUpdate, cleanupApks, type Release } from '../update';
import UpdateDialog from '../components/UpdateDialog';

// Shell: swipe-in side drawer with every module + user-chosen bottom bar.
export default function MainTabs({ session, onSignOut }: { session: LoginSession; onSignOut: () => void }) {
  const { settings } = useSettings();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(settings.tabs[0] ?? 'home');
  const [unread, setUnread] = useState(0);
  // Start the slow loads now so the tabs open with data; the notification call also feeds the unread dot.
  useEffect(() => {
    prefetch('notif', () => ituLive.getNotifications()).then((r) => setUnread(r.CountUnread ?? 0), () => {});
    prefetch('ninova', () => ituLive.getNinovaFeed()).catch(() => {});
    prefetch('kepler', fetchKepler).catch(() => {});
    pruneCache().catch(() => {});
  }, []);
  // Register the background check once per start (also records what's already there, so nothing old fires).
  useEffect(() => { setNotifications(settings.notify).catch(() => {}); }, []);
  const [update, setUpdate] = useState<Release | null>(null);
  useEffect(() => { cleanupApks(); checkUpdate().then(setUpdate, () => {}); }, []);

  const tabs = settings.tabs.filter((k) => byKey[k]);
  const ctx: Ctx = { session, setUnread, onSignOut };
  const routes = useMemo(() => tabs.map((k) => ({
    key: k, title: byKey[k].title, focusedIcon: byKey[k].iconActive ?? byKey[k].icon, unfocusedIcon: byKey[k].icon,
    badge: k === 'notif' && unread > 0,
  })), [tabs.join(), unread]);
  const tabIndex = tabs.indexOf(current);
  const [lastTab, setLastTab] = useState(tabs[0]);
  const go = (k: string) => { if (tabs.includes(current)) setLastTab(current); setCurrent(k); setOpen(false); };
  // Android back: close the drawer, or leave a drawer-only module for the last bottom tab.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (open) { setOpen(false); return true; }
      if (tabIndex < 0) { setCurrent(tabs.includes(lastTab) ? lastTab : tabs[0]); return true; }
      return false;
    });
    return () => sub.remove();
  }, [open, tabIndex, lastTab, tabs.join()]);

  return (
    <DrawerCtx.Provider value={() => setOpen(true)}>
      <DrawerLayout open={open} onOpen={() => setOpen(true)} onClose={() => setOpen(false)} swipeEdgeWidth={48}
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
        {tabIndex >= 0 ? (
          <BottomNavigation navigationState={{ index: tabIndex, routes }} onIndexChange={(i) => setCurrent(tabs[i])}
            renderScene={({ route }) => byKey[route.key].render(ctx)} />
        ) : (
          <View style={[styles.flex, { backgroundColor: theme.colors.background }]}>{byKey[current].render(ctx)}</View>
        )}
      </DrawerLayout>
      <UpdateDialog release={update} onClose={() => setUpdate(null)} />
    </DrawerCtx.Provider>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, name: { paddingHorizontal: 28 }, unit: { paddingHorizontal: 28, paddingBottom: 12, opacity: 0.7 } });
