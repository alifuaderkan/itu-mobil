import { useEffect, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { Appbar, Portal, ProgressBar, useTheme } from 'react-native-paper';
import { WebView, type WebViewProps } from 'react-native-webview';
import { UA } from '../api/web';
import Animated from 'react-native-reanimated';
import { screenEnter } from './Motion';

// Full-screen in-app browser. Shares the native cookie store with fetch, so ITU sessions opened by the app carry over.
// Rendered in a Paper Portal, not an RN <Modal>: on Android a Modal is a separate window that doesn't resize for the
// keyboard, which left the bank's card form cut off with a blank area below (12-14).
// Downloads are disabled natively (patches/react-native-webview+*.patch): Kampüs Kart's hidden privacy-PDF iframe
// otherwise lands in Downloads on every page load.
export default function WebModal({ title, source, onClose, onNavigate, inject }: {
  title: string; source: WebViewProps['source'] | null; onClose: () => void; onNavigate?: (url: string) => boolean | void;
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
  return (
    <Portal>
      <Animated.View entering={screenEnter()} style={StyleSheet.absoluteFill}>
      <KeyboardAvoidingView style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.background }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Appbar.Header elevated>
          <Appbar.Action icon="close" onPress={onClose} accessibilityLabel="Kapat" />
          <Appbar.Content title={title} />
        </Appbar.Header>
        {progress < 1 && <ProgressBar progress={progress} />}
        <WebView source={source} userAgent={UA} sharedCookiesEnabled thirdPartyCookiesEnabled startInLoadingState
          injectedJavaScriptBeforeContentLoaded={inject} injectedJavaScriptBeforeContentLoadedForMainFrameOnly
          style={{ flex: 1 }} onLoadProgress={(e) => setProgress(e.nativeEvent.progress)}
          onNavigationStateChange={(s) => { if (onNavigate?.(s.url)) onClose(); }} />
      </KeyboardAvoidingView>
      </Animated.View>
    </Portal>
  );
}
