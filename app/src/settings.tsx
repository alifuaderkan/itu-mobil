// User prefs (bottom-bar modules, theme), persisted in AsyncStorage.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type ThemePref = 'system' | 'light' | 'dark';
export type Settings = { tabs: string[]; theme: ThemePref; notify: boolean; dynamicColor: boolean };
export const DEFAULTS: Settings = { tabs: ['home', 'ninova', 'kepler', 'food', 'notif'], theme: 'system', notify: true, dynamicColor: true };
export const MAX_TABS = 5; // Material 3 bottom bar limit
const KEY = 'itu.settings';

const Ctx = createContext<{ settings: Settings; update: (p: Partial<Settings>) => void }>({ settings: DEFAULTS, update: () => {} });

export function SettingsProvider({ children }: { children: (s: Settings) => ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => setSettings({ ...DEFAULTS, ...(v ? JSON.parse(v) : {}) }), () => setSettings(DEFAULTS));
  }, []);
  if (!settings) return null;
  const update = (p: Partial<Settings>) => {
    const next = { ...settings, ...p };
    setSettings(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  };
  return <Ctx.Provider value={{ settings, update }}>{children(settings)}</Ctx.Provider>;
}

export const useSettings = () => useContext(Ctx);
