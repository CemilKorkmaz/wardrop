# Wardrop Try-On native module

This Expo module runs the 2D virtual try-on pipeline on the phone:

1. **Android:** Kotlin + ONNX Runtime (`selfie_multiclass_256x256.onnx`) with the CPU/NNAPI-capable mobile runtime.
2. **iOS:** Swift + Core ML (`selfie_multiclass_256x256.mlmodel`, Neural Engine/GPU/CPU).
3. **OpenCV:** clothing mask cleanup, optional GrabCut refinement, body-relative mesh warp, fabric shading and alpha compositing.
4. **React Native:** wardrobe/photo selection, progress, before/after result, outfit record and gallery save.

The mannequin shown by React Native is a static transparent PNG. No Three.js, WebView or server-side try-on request is used by the 2D path.

## Development build

The module contains native code and cannot run in Expo Go.

```sh
npx expo prebuild
npx expo run:android
# or
npx expo run:ios
```

For EAS, use the existing `development` profile (it sets `developmentClient: true`).

## Model

The multiclass selfie parser produces six classes: background, hair, body skin, face skin, clothes and other. Wardrop uses the clothes channel, then OpenCV refines the mask. The ONNX model is bundled for Android and the equivalent Core ML model is bundled for iOS, so no network request is needed for inference.
