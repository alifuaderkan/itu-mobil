// CI build number → versionCode (so each APK installs as an update) and a readable versionName (was stuck at 1.0.0):
// build N → 1.<N/10>.<N%10>, e.g. 17 → 1.1.7, 23 → 1.2.3.
const OTA_URL = 'https://itu-ota.alifuaderkan.workers.dev/manifest';

// Plain HTTP only for the ITU radio (stream + "now playing"), which has no HTTPS; everything else must be HTTPS.
const { withAndroidManifest, withDangerousMod, withMainActivity } = require('expo/config-plugins');
const fs = require('fs'), path = require('path');
const NETWORK_CONFIG = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">160.75.86.29</domain>
    <domain includeSubdomains="false">eskiweb.radyo.itu.edu.tr</domain>
  </domain-config>
</network-security-config>
`;
const radioOnlyCleartext = (config) => withDangerousMod(withAndroidManifest(config, (c) => {
  c.modResults.manifest.application[0].$['android:networkSecurityConfig'] = '@xml/network_security_config';
  return c;
}), ['android', (c) => {
  const dir = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res/xml');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'network_security_config.xml'), NETWORK_CONFIG);
  return c;
}]);

// Without a request, MIUI/HyperOS and some Samsung builds hold third-party apps at 60 Hz even on 90/120 Hz panels
// (screen recording of the services sheet: every 3rd frame at 90 Hz was a repeat). Ask for the highest refresh rate
// the panel offers at its current resolution, and on Android 15+ the HIGH frame-rate category. Native change → full APK, not OTA.
const HIGH_REFRESH = `
    // High refresh rate (see app.config.js)
    try {
      @Suppress("DEPRECATION") val disp = windowManager.defaultDisplay
      val cur = disp.mode
      val best = disp.supportedModes.filter { it.physicalWidth == cur.physicalWidth && it.physicalHeight == cur.physicalHeight }.maxByOrNull { it.refreshRate }
      if (best != null) window.attributes = window.attributes.apply { preferredDisplayModeId = best.modeId; preferredRefreshRate = best.refreshRate }
    } catch (e: Throwable) {}
    // Android 15+ (adaptive refresh rate): every View votes "Normal" (~60 Hz) unless it asks otherwise, only views that redraw
    // vote, and setRequestedFrameRate on a ViewGroup does NOT reach its children. So ask on every view, before every frame:
    // React Native adds views all the time and its ViewGroup swallows requestLayout, so a global-layout listener never saw
    // views mounted later (the services sheet stayed at 60 Hz). Seen on a HyperOS/Android 16 phone.
    try {
      if (Build.VERSION.SDK_INT >= 35) {
        val root = window.decorView
        root.viewTreeObserver.addOnPreDrawListener { wantHighFrameRate(root); true }
      }
    } catch (e: Throwable) {}
`;
const HIGH_FN = `
  private fun wantHighFrameRate(v: android.view.View) {
    if (v.requestedFrameRate != android.view.View.REQUESTED_FRAME_RATE_CATEGORY_HIGH) v.requestedFrameRate = android.view.View.REQUESTED_FRAME_RATE_CATEGORY_HIGH
    if (v is android.view.ViewGroup) for (i in 0 until v.childCount) wantHighFrameRate(v.getChildAt(i))
  }

`;
// Files shared to us ("Paylaş → İTÜ'm", expo-sharing in app.json; no text/plain there, so links and text don't list us). Android replays
// the intent that first opened the app when it is restored or reopened from recents: without this, an old share would be offered again.
const DROP_OLD_SHARE = `// Drop an old share (see app.config.js)
    if ((savedInstanceState != null || (intent.flags and android.content.Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) &&
      intent.action?.startsWith(android.content.Intent.ACTION_SEND) == true) intent = android.content.Intent(android.content.Intent.ACTION_MAIN)
    `;
const highRefreshRate = (config) => withMainActivity(config, (c) => {
  if (!c.modResults.contents.includes('High refresh rate')) {
    c.modResults.contents = c.modResults.contents.replace('super.onCreate(null)', `${DROP_OLD_SHARE}super.onCreate(null)${HIGH_REFRESH}`)
      .replace('  /**\n   * Returns the name of the main component', `${HIGH_FN}  /**\n   * Returns the name of the main component`);
  }
  return c;
});

module.exports = ({ config }) => {
  const build = Number(process.env.GITHUB_RUN_NUMBER) || 1;
  return highRefreshRate(radioOnlyCleartext({
    ...config,
    version: `1.${Math.floor(build / 10)}.${build % 10}`,
    android: { ...config.android, versionCode: build },
    // OTA: JS-only changes ship as a few-MB bundle from our Cloudflare Worker (ota/); a native change (new fingerprint)
    // still needs a full APK. Applied on the next cold start.
    // CI passes the fingerprint it already computed: with the policy object, gradle re-fingerprints mid-build while
    // android/ fills with build output, which stalled the build for 30+ min.
    runtimeVersion: process.env.OTA_RUNTIME || { policy: 'fingerprint' },
    // Signed updates: the app rejects any manifest not signed by the key in CI secret OTA_SIGNING_KEY.
    updates: {
      url: OTA_URL, checkAutomatically: 'ON_LOAD', fallbackToCacheTimeout: 0,
      codeSigningCertificate: './certs/certificate.pem',
      codeSigningMetadata: { keyid: 'main', alg: 'rsa-v1_5-sha256' },
    },
  }));
};
