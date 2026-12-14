// CI build number → versionCode (so each APK installs as an update) and a readable versionName (was stuck at 1.0.0):
// build N → 1.<N/10>.<N%10>, e.g. 17 → 1.1.7, 23 → 1.2.3.
module.exports = ({ config }) => {
  const build = Number(process.env.GITHUB_RUN_NUMBER) || 1;
  return {
    ...config,
    version: `1.${Math.floor(build / 10)}.${build % 10}`,
    android: { ...config.android, versionCode: build },
  };
};
