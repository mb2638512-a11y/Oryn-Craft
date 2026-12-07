# ORYN Craft — Android Releases

Installable APK builds of ORYN Craft for Android (10+, ARM64).

## Download (latest)

**GitHub Releases (recommended):** https://github.com/mb2638512-a11y/Oryn-Craft/releases

Open the newest pre-release and download the `.apk` asset — that is always the latest build.

A new pre-release APK is published automatically on every production merge, so the topmost release on the Releases page is always the newest build.

### Current build — v1.0.7 (build 65)

Direct APK download: https://github.com/mb2638512-a11y/Oryn-Craft/releases/download/oryn-v1.0.7-arm64-build-65/ORYN-Craft-v1.0.7-Android10plus-ARM64-65.apk

Release page: https://github.com/mb2638512-a11y/Oryn-Craft/releases/tag/oryn-v1.0.7-arm64-build-65

A new pre-release APK is published automatically on every production merge, so the topmost release on the Releases page is always the newest build.

### Latest verified build (direct artifact)

- Build run: https://github.com/mb2638512-a11y/Oryn-Craft/actions/runs/47890526675
- On that page, open the **Artifacts** section at the bottom and download `oryn-craft-arm64-bundled-60` (a zip file) — the APK is inside it. This artifact is kept for 30 days from the build.

## Install

1. Download the APK on your phone.
2. If a previous ORYN Craft build is already installed and Android reports a signature conflict, uninstall the old app first. Your prompts live in the cloud, so nothing is lost — just sign in again after installing.
3. Open the APK and install it. Allow "install from unknown sources" for your browser/files app if Android asks.
4. Sign in with email & password or Google — your library syncs automatically across web and Android.

## How releases are made

Every merge to the production branch (`firebase-auth-provider-separation`) builds a fresh ARM64 APK through `.github/workflows/android-direct-apk.yml`, verifies it (signature, package `com.oryncraft`, min SDK 29, embedded JS bundle), and publishes it as a GitHub pre-release with a direct download link.

## Notes

- Requires Android 10 (API 29) or newer on an ARM64 device.
- Builds use the stable release signing key when the keystore secrets are configured; otherwise they are debug-signed, which can require uninstalling a previous differently-signed build first.
