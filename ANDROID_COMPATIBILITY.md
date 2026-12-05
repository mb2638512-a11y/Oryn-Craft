# ORYN Craft Android compatibility

## Android 9 Lite (API 28)

Android 9 Lite is a local-only build. The prompt library, local database, categories, collections, favorites, search, and image/video prompt attachments remain available. All peer-to-peer features are disabled: AlterSend, Bare Kit, Nearby Connections, device pairing, phone-to-phone file transfer, and live Stream Lab sync. The Lite build removes both P2P native modules and substitutes safe JavaScript stubs so the app does not try to load missing native modules.

## Android 10+ Full (API 29+)

The Full build includes AlterSend and the Bare Kit native runtime, as well as the Nearby Connections module. It targets Android 10 (API 29) and newer. The universal APK is checked for `arm64-v8a`, `armeabi-v7a`, `x86`, and `x86_64`. The Play Store AAB is built from this Full variant.

## Distribution

These are separate APK variants, not one APK with a manifest override. Install Android 9 Lite on API 28 devices. Install Android 10+ Full on API 29 or newer. The Android 10+ AAB is for Play Store distribution and does not claim Android 9 support.

CI checks the minimum SDK, embedded JavaScript bundle, absence/presence of P2P native libraries as appropriate, and AAB/APK file existence. Passing CI is build verification, not a substitute for physical-device testing.
