// Expo Router owns the application entry point (src/app/_layout.tsx). The router
// entry calls registerRootComponent internally, so this file only keeps `tsc`
// and package.json "main" resolution working.
export {};
import 'expo-router/entry-classic';
