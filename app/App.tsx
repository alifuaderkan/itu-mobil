import { useEffect, useState } from 'react';
import { useColorScheme, View } from 'react-native';
import { ActivityIndicator, MD3DarkTheme, MD3LightTheme, PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useMaterial3Theme } from '@pchmn/expo-material3-theme';
import { SettingsProvider } from './src/settings';
import { StatusBar } from 'expo-status-bar';
import { lightTheme, darkTheme, ITU_SEED } from './src/theme/theme';
import { restore, signOut } from './src/api/auth';
import type { LoginSession } from './src/api/client';
import MainTabs from './src/screens/MainTabs';
import LoginScreen from './src/screens/LoginScreen';
import Animated from 'react-native-reanimated';
import { screenEnter } from './src/components/Motion';

export default function App() {
  const system = useColorScheme();
  const [session, setSession] = useState<LoginSession | null | undefined>(undefined); // undefined = restoring
  // Material You: the phone's wallpaper palette on Android 12+, else a palette generated from ITU blue.
  const { theme: m3 } = useMaterial3Theme({ fallbackSourceColor: ITU_SEED });

  useEffect(() => { restore().then(setSession, () => setSession(null)); }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <SettingsProvider>{(settings) => {
        const dark = settings.theme === 'system' ? system === 'dark' : settings.theme === 'dark';
        // Dynamic color on → device/Material You palette; off → fixed ITU theme. Keep Paper's extra keys (elevation…).
        const theme = settings.dynamicColor
          ? (dark ? { ...MD3DarkTheme, colors: { ...MD3DarkTheme.colors, ...m3.dark } } : { ...MD3LightTheme, colors: { ...MD3LightTheme.colors, ...m3.light } })
          : (dark ? darkTheme : lightTheme);
        return (
      <PaperProvider theme={{ ...theme, roundness: 6 }}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        {session === undefined ? (
          <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator /></View>
        ) : (
          <Animated.View key={session ? 'main' : 'login'} entering={screenEnter(!session)} style={{ flex: 1 }}>
            {session ? <MainTabs session={session} onSignOut={() => signOut().then(() => setSession(null))} />
              : <LoginScreen onDone={setSession} />}
          </Animated.View>
        )}
      </PaperProvider>
        );
      }}</SettingsProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
