// The phone app is released together with the desktop app, so it has the same version. The rest is in app.json.
const { version } = require('../package.json');

const [major, minor, patch] = version.split('.').map(Number);

module.exports = ({ config }) => ({
  ...config,
  version,
  ios: { ...config.ios, buildNumber: version },
  // Android needs a whole number that grows with every release.
  android: { ...config.android, versionCode: major * 10_000 + minor * 100 + patch },
});
