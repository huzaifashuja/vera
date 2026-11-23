const { withGradleProperties } = require('@expo/config-plugins');

// Ships 64-bit ARM only (every current phone). Without it the APK carries emulator and 32-bit
// copies of every native library (ML Kit OCR, React Native) and grows from about 78 MB to about
// 176 MB. The SmolVLM2 build used to limit this as a side effect; this keeps the size on purpose.
// React Native's Gradle plugin reads reactNativeArchitectures for the whole app.
// For an emulator build: ./gradlew assembleRelease -PreactNativeArchitectures=x86_64
module.exports = function withArm64Only(config) {
  return withGradleProperties(config, (cfg) => {
    const item = cfg.modResults.find((i) => i.type === 'property' && i.key === 'reactNativeArchitectures');
    if (item) item.value = 'arm64-v8a';
    else cfg.modResults.push({ type: 'property', key: 'reactNativeArchitectures', value: 'arm64-v8a' });
    return cfg;
  });
};
