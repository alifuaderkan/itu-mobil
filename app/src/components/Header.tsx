import { createContext, useContext, type ReactNode } from 'react';
import { View } from 'react-native';
import { Appbar } from 'react-native-paper';

export const DrawerCtx = createContext<() => void>(() => {});
// Height the floating bottom bar covers; scroll views end with <BarSpace /> so their last rows clear it. 0 off the bar.
export const BarInset = createContext(0);
export function BarSpace() { return <View style={{ height: useContext(BarInset) }} />; }

// Top app bar; extra actions go in children, the side-menu button sits last (the drawer opens from the right).
export default function Header({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  const openDrawer = useContext(DrawerCtx);
  return (
    <Appbar.Header elevated>
      <Appbar.Content title={title} subtitle={subtitle} />
      {children}
      <Appbar.Action icon="menu" onPress={openDrawer} accessibilityLabel="Menü" />
    </Appbar.Header>
  );
}
