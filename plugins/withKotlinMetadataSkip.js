const { withProjectBuildGradle } = require('@expo/config-plugins');

const MARKER = '// @sukoon-kotlin-metadata';

// Firebase's current Android libraries (Auth, AI Logic, the on-device SDK through ML Kit) are built
// with Kotlin 2.4, newer than the Kotlin this Expo SDK compiles with. Kotlin's standard library
// stays backward compatible, so the metadata version check is skipped in every module. Remove this
// plugin once Expo moves to Kotlin 2.4 or newer.
const BLOCK = `
${MARKER}
allprojects {
    tasks.matching { it.class.name.contains('KotlinCompile') }.configureEach { task ->
        if (task.hasProperty('compilerOptions')) {
            task.compilerOptions.freeCompilerArgs.add('-Xskip-metadata-version-check')
        }
    }
}
`;

module.exports = function withKotlinMetadataSkip(config) {
  return withProjectBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARKER)) cfg.modResults.contents += BLOCK;
    return cfg;
  });
};
