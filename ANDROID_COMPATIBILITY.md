# ORYN Craft Android compatibility

## Full-feature Android build

The `android-api28-full` branch builds the full AlterSend / Bare Kit P2P feature set with Android API 28 (Android 9) as the minimum supported Android version.

This minimum is required by the currently pinned `react-native-b4a` Android library, whose Android Gradle configuration declares `minSdk 28`. The app must not claim Android 7 compatibility while this dependency is present and active.

## Android 7 / API 24 status

Android 7 compatibility remains an unresolved target on the `main` branch. Do not use a manifest override to force installation: it can hide an actual runtime incompatibility. A separate legacy build requires a verified dependency replacement or a build-time feature split that excludes every API-28-only native component, followed by Android 7 runtime testing.

## Build verification

The Android workflow checks the generated APK's declared minimum SDK, all four native ABI directories (`arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64`), and the embedded React Native JS bundle. It also creates a Play Store AAB. Passing CI is build verification, not a substitute for installing and testing on physical devices.
