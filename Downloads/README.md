# ORYN Craft Android Downloads

This folder is the download index for the Android builds.

## Android 9 Lite
- Minimum Android: 9 (API 28)
- P2P / AlterSend: disabled
- Includes local prompt library, categories, collections, favorites, search and media attachments.
- **[Download Android 9 Lite APK (ZIP, 43.1 MiB)](https://github.com/mb2638512-a11y/Oryn-Craft/actions/runs/47536997559/artifacts/15940043567)** — extract the ZIP and install the APK.

## Android 10–16 Full
- Minimum Android: 10 (API 29)
- P2P / AlterSend: enabled
- Universal ABI build intended to include arm64-v8a, armeabi-v7a, x86 and x86_64.
- **[Download Android 10+ Full APK (ZIP, 133 MiB)](https://github.com/mb2638512-a11y/Oryn-Craft/actions/runs/47536997559/artifacts/15939813954)** — extract the ZIP and install the APK.
- **[Download Play Store AAB (ZIP, 162.8 MiB)](https://github.com/mb2638512-a11y/Oryn-Craft/actions/runs/47536997559/artifacts/15940256777)**.

## Build verification status

The linked workflow is configured to verify minSdk, targetSdk 36 (Android 16), embedded JavaScript bundle, and the Full build's four native ABI libraries before uploading artifacts. Do not treat a build as downloadable until its job completes successfully and the named artifact appears in the Artifacts section.

**Important:** GitHub Actions artifacts are workflow-run downloads, not permanent files committed into this repository. They are retained according to the repository's Actions artifact-retention settings. Verified build run: [#254 — successful](https://github.com/mb2638512-a11y/Oryn-Craft/actions/runs/47536997559). Artifacts are retained until 4 January 2027.
