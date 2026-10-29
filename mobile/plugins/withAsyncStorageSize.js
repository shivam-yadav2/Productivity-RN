/**
 * Raises Android AsyncStorage's size cap, which defaults to 6 MB for the whole store.
 *
 * Everything the app keeps — every transaction, habit log and note — lives in
 * AsyncStorage, and at the default cap the store refuses further writes once it is full
 * (several years of a heavy user's data, sooner with a large import). The cap is a
 * build-time Gradle property, and `android/` is regenerated on every prebuild, so it is
 * set here rather than by editing gradle.properties by hand.
 */
const { withGradleProperties } = require('expo/config-plugins');

const KEY = 'AsyncStorage_db_size_in_MB';

module.exports = function withAsyncStorageSize(config, { sizeMB = 64 } = {}) {
  return withGradleProperties(config, (cfg) => {
    cfg.modResults = cfg.modResults.filter((item) => !(item.type === 'property' && item.key === KEY));
    cfg.modResults.push({ type: 'property', key: KEY, value: String(sizeMB) });
    return cfg;
  });
};
