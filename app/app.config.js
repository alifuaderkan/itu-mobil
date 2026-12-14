// CI build number → versionCode, so each APK from GitHub Actions installs as an update over the previous one.
module.exports = ({ config }) => ({
  ...config,
  android: { ...config.android, versionCode: Number(process.env.GITHUB_RUN_NUMBER) || 1 },
});
