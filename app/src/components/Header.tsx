import { createContext, useContext, type ReactNode } from 'react';
import { Appbar } from 'react-native-paper';

export const DrawerCtx = createContext<() => void>(() => {});

// Top app bar with the side-menu button; extra actions go in children.
export default function Header({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  const openDrawer = useContext(DrawerCtx);
  return (
    <Appbar.Header elevated>
      <Appbar.Action icon="menu" onPress={openDrawer} accessibilityLabel="Menü" />
      <Appbar.Content title={title} subtitle={subtitle} />
      {children}
    </Appbar.Header>
  );
}
