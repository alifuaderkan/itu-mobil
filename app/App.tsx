import { useEffect, useState } from 'react';
import { useColorScheme, View } from 'react-native';
import { ActivityIndicator, PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SettingsProvider } from './src/settings';
import { StatusBar } from 'expo-status-bar';
import { lightTheme, darkTheme } from './src/theme/theme';
import { restore, signOut } from './src/api/auth';
import type { LoginSession } from './src/api/client';
import MainTabs from './src/screens/MainTabs';
import LoginScreen from './src/screens/LoginScreen';

export default function App() {
  const system = useColorScheme();
  const [session, setSession] = useState<LoginSession | null | undefined>(undefined); // undefined = restoring

  useEffect(() => { restore().then(setSession, () => setSession(null)); }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <SettingsProvider>{(settings) => {
        const dark = settings.theme === 'system' ? system === 'dark' : settings.theme === 'dark';
        return (
      <PaperProvider theme={dark ? darkTheme : lightTheme}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        {session === undefined ? (
          <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator /></View>
        ) : session ? (
          <MainTabs session={session} onSignOut={() => signOut().then(() => setSession(null))} />
        ) : (
          <LoginScreen onDone={setSession} />
        )}
      </PaperProvider>
        );
      }}</SettingsProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
