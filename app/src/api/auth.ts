// "Log in once, never again": creds + device id live in SecureStore (Android Keystore / iOS Keychain).
// The Token lasts ~31 days; every app start refreshes it silently with the stored creds.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { getRandomBytes } from 'expo-crypto';
import { ituLive, LoginSession } from './client';
import { resetKepler } from './kepler';

// Empties the native cookie jar that fetch and the WebView share (Android: CookieManager.removeAllCookies). RN internal
// with no TS types; CI fails the build if a React Native upgrade drops it. The native side never calls back when the
// device has no WebView, so give up after 3 s instead of hanging sign-out.
function clearCookies() {
  const { default: net } = require('react-native/Libraries/Network/RCTNetworking') as { default: { clearCookies: (cb: () => void) => void } };
  return new Promise<void>((r) => { net.clearCookies(() => r()); setTimeout(r, 3000); });
}

const K = { creds: 'itu.creds', device: 'itu.deviceId', session: 'itu.session' };


async function deviceId() {
  let id = await SecureStore.getItemAsync(K.device);
  if (!id) {
    // 16 hex chars, like Android's getUniqueId(); stable for this install.
    id = Array.from(getRandomBytes(8), (b) => b.toString(16).padStart(2, '0')).join('');
    await SecureStore.setItemAsync(K.device, id);
  }
  return id;
}

async function apply(s: LoginSession, sid: string) {
  ituLive.setSession({ Token: s.Token, SecurityId: sid });
  await SecureStore.setItemAsync(K.session, JSON.stringify(s));
  return s;
}

export async function signIn(userName: string, password: string) {
  const sid = await deviceId();
  const s = await ituLive.login(userName, password, sid);
  await SecureStore.setItemAsync(K.creds, JSON.stringify({ userName, password }));
  return apply(s, sid);
}

// On app start: open instantly with the saved token, then quietly log in again in the background so the token never
// gets old (user's call, 12-14: "her girdiğinde çaktırmadan yenilensin"). Offline or a failed refresh keeps the old one.
export async function restore(): Promise<LoginSession | null> {
  const [raw, creds, sid] = await Promise.all([
    SecureStore.getItemAsync(K.session), SecureStore.getItemAsync(K.creds), deviceId(),
  ]);
  if (!creds) return null;
  const { userName, password } = JSON.parse(creds);
  const relogin = () => ituLive.login(userName, password, sid).then((s) => apply(s, sid));
  const saved: LoginSession | null = raw ? JSON.parse(raw) : null;
  if (saved) {
    relogin().catch(() => {});
    return apply(saved, sid);
  }
  return relogin().catch(() => null);
}

// Background tasks: use the saved token as is (no relogin from the background).
export async function loadSaved(): Promise<boolean> {
  const [raw, sid] = await Promise.all([SecureStore.getItemAsync(K.session), deviceId()]);
  if (!raw) return false;
  ituLive.setSession({ Token: JSON.parse(raw).Token, SecurityId: sid });
  return true;
}

// Used by the Ninova web login (girisv3 has no token exchange, only the password form).
export async function getCreds(): Promise<{ userName: string; password: string } | null> {
  const raw = await SecureStore.getItemAsync(K.creds);
  return raw ? JSON.parse(raw) : null;
}

export async function signOut() {
  await Promise.all([K.creds, K.session].map((k) => SecureStore.deleteItemAsync(k)));
  // Personal data cached for offline use and the notification state go too.
  const keys = await AsyncStorage.getAllKeys().catch(() => [] as string[]);
  await AsyncStorage.removeMany(keys.filter((k) => k.startsWith('api:') || k === 'notify.state' || k.startsWith('board.'))).catch(() => {});
  // Web sessions (Ninova, OBS, Kampüs Kart) live in cookies; left behind, the next account would act as this one.
  await clearCookies();
  resetKepler();
  ituLive.setSession(null);
}
