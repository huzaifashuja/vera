const { withMainActivity } = require('@expo/config-plugins');

const IMPORT_LINE = 'import dev.matinzd.healthconnect.permissions.HealthConnectPermissionDelegate';
const CALL_LINE = 'HealthConnectPermissionDelegate.setPermissionDelegate(this)';

/**
 * Registers the Health Connect permission delegate in MainActivity.onCreate (Kotlin).
 * Idempotent: running prebuild twice does not add the call twice.
 */
module.exports = function withHealthConnectDelegate(config) {
  return withMainActivity(config, (mod) => {
    if (mod.modResults.language !== 'kt') {
      throw new Error('withHealthConnectDelegate expects a Kotlin MainActivity');
    }
    let src = mod.modResults.contents;

    if (!src.includes(IMPORT_LINE)) {
      src = src.replace(/(package [^\n]+\n)/, `$1\n${IMPORT_LINE}\n`);
    }
    if (!src.includes(CALL_LINE)) {
      src = src.replace(/(super\.onCreate\([^)]*\))/, `$1\n    ${CALL_LINE}`);
    }
    mod.modResults.contents = src;
    return mod;
  });
};
