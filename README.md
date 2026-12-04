# Adnan Prompt Library

A premium, offline-first Android prompt manager. Prompts, custom categories and selected media are stored on the device. No account or cloud backend is required.

## Features
- Dark mobile workspace: Library, Saved, Templates and Settings
- Local SQLite storage with automatic migrations for existing installations
- Create, edit, duplicate, favourite, delete and search prompts
- Built-in categories plus user-created custom categories
- Tags, tag filters, newest/A–Z sorting and category filtering
- Attach multiple images and videos to a prompt
- Selected media is copied into the app's private document storage, so it survives app restarts and the original gallery item can be moved or removed
- Image previews and video attachment indicators in prompt details
- One-tap copy of prompt text, plus copy with title
- Starter templates and JSON backup export/import
- Custom categories are included in JSON backups

## Important backup note
The JSON backup contains prompt text, categories, tags, favourites and local attachment references. It does **not** embed the actual image/video file bytes. When moving to another phone, media files must be transferred separately; JSON import alone restores prompt text and metadata, not the media files.

## Stack
- Expo SDK 54, React Native 0.81, React 19 and TypeScript
- expo-sqlite for local database
- expo-image-picker for selecting images/videos
- expo-file-system for copying selected media into app-private storage
- expo-clipboard for copy/import actions

## Run
```bash
npm install
npx expo install --fix
npx expo start
```

## Android build
Install and configure EAS CLI, then:
```bash
npm install -g eas-cli
eas build:configure
eas build --platform android --profile preview
```

An EAS account is needed for cloud APK builds. A local Android build can also be configured with the Android SDK and Gradle.

## Verification status
The feature code and dependencies have been committed. No APK has been generated and no physical-device or runtime test has yet been completed. Build, TypeScript and on-device media-permission/storage checks are still required before release.
