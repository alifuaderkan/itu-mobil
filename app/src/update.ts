// In-app updates from GitHub Releases: CI publishes tag build-N with versionCode N (app.config.js), so a release is
// newer when N > our versionCode. The APK is downloaded to cache and handed to Android's package installer.
import * as Application from 'expo-application';
import { File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';

const REPO = 'alifuaderkan/itu-mobil';
export const APP_ID = 'dev.itumaterial.app';
export type Release = { build: number; notes: string; apk: string; page: string };

export const currentBuild = () => Number(Application.nativeBuildVersion) || 0;
// Expo Go / dev builds report the host app's version; only the real APK can update itself.
export const canUpdate = () => Application.applicationId === APP_ID;

export async function latestRelease(): Promise<Release | null> {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) return null;
  const j = await r.json();
  const apk = j.assets?.find((a: any) => a.name.endsWith('.apk'))?.browser_download_url;
  const build = Number(/build-(\d+)/.exec(j.tag_name ?? '')?.[1]);
  return apk && build ? { build, notes: (j.body ?? '').trim(), apk, page: j.html_url } : null;
}

export async function checkUpdate(): Promise<Release | null> {
  if (!canUpdate()) return null;
  const rel = await latestRelease();
  return rel && rel.build > currentBuild() ? rel : null;
}

export async function installUpdate(rel: Release) {
  const file = new File(Paths.cache, `itu-material-${rel.build}.apk`);
  if (!file.exists) await File.downloadFileAsync(rel.apk, file, { idempotent: true });
  const uri = await getContentUriAsync(file.uri);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: uri, type: 'application/vnd.android.package-archive', flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
  });
}
