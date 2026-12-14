// CI build number → versionCode (so each APK installs as an update) and a readable versionName (was stuck at 1.0.0):
// build N → 1.<N/10>.<N%10>, e.g. 17 → 1.1.7, 23 → 1.2.3.
const OTA_URL = 'https://itu-ota.alifuaderkan.workers.dev/manifest';

module.exports = ({ config }) => {
  const build = Number(process.env.GITHUB_RUN_NUMBER) || 1;
  return {
    ...config,
    version: `1.${Math.floor(build / 10)}.${build % 10}`,
    android: { ...config.android, versionCode: build },
    // OTA: JS-only changes ship as a few-MB bundle from our Cloudflare Worker (ota/); a native change (new fingerprint)
    // still needs a full APK. Applied on the next cold start.
    runtimeVersion: { policy: 'fingerprint' },
    updates: { url: OTA_URL, checkAutomatically: 'ON_LOAD', fallbackToCacheTimeout: 0 },
  };
};
