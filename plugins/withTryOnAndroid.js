const { withAppBuildGradle } = require('@expo/config-plugins');

/**
 * OpenCV and ONNX Runtime ship native libraries for every Android ABI.
 * Wardrop's release APK targets current 64-bit phones; filtering the other
 * ABIs keeps the download practical without changing app code.
 */
module.exports = function withTryOnAndroid(config) {
  return withAppBuildGradle(config, (gradle) => {
    const marker = '// wardrop-tryon-abi-filter';
    if (!gradle.modResults.contents.includes(marker)) {
      gradle.modResults.contents = gradle.modResults.contents.replace(
        /defaultConfig\s*\{/,
        `defaultConfig {\n        ${marker}\n        ndk { abiFilters 'arm64-v8a' }`,
      );
    }
    return gradle;
  });
};
