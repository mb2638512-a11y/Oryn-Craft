# ORYN Craft Android compatibility

## Android 9 Lite (API 28)

The Android 9 Lite build keeps the prompt library, local storage, prompt/media attachments, and the separate Oryn Nearby Connections transport. It intentionally excludes the `react-native-bare-kit` native module and the AlterSend direct-P2P worklet runtime because the upstream Bare Kit Android library declares `minSdk 29`. The Lite build must never package `libbare-kit.so`.

## Android 10+ Full (API 29+)

The Full build includes AlterSend and the Bare Kit native runtime. It targets Android 10 (API 29) and newer. The universal APK is checked for `arm64-v8a`, `armeabi-v7a`, `x86`, and `x86_64`. The Play Store AAB is built from this Full variant.

## Distribution

These are two APK variants, not one APK with a manifest override. Install Android 9 Lite on API 28 devices. Install Android 10+ Full on API 29 or newer. The Android 10+ AAB is for Play Store distribution and does not claim Android 9 support.

CI checks the minimum SDK, embedded JavaScript bundle, expected native libraries, and AAB/APK file existence. Passing CI is build verification, not a substitute for physical-device testing.
