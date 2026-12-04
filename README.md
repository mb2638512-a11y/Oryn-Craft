# Adnan Prompt Library

A premium, offline-first Android prompt manager. Prompts, custom categories and selected media are stored on the device. No account or cloud backend is required.

## Features
- Dark mobile workspace: Library, Saved, Templates and Settings
- Local SQLite storage with automatic migrations for existing installations
- Create, edit, duplicate, favourite, delete and search prompts
- Built-in categories plus user-created custom categories
- Tags, tag filters, newest/A–Z/most-used sorting
- Attach multiple images and videos to a prompt
- Selected media is copied into the app's private document storage, so it survives app restarts
- Image previews and video attachment indicators in prompt details
- One-tap copy, copy with title, copy as Markdown, native share sheet, and interactive "Use prompt" workflow
- Fill `{{variables}}` with values, preview the completed prompt, copy it or save it as a customized prompt
- Local usage tracking so frequently used prompts can be sorted to the top
- Starter templates and JSON backup export/import
- Custom categories are included in JSON backups

## Backup limitation
The JSON backup contains prompt text, categories, tags, favourites, usage metadata and local attachment references. It does **not** embed the actual image/video file bytes. When moving to another phone, media files must be transferred separately; JSON import alone restores prompt text and metadata, not the media files.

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
The source and feature updates are committed to GitHub. No APK has been generated and no physical-device or runtime test has yet been completed. The GitHub Actions typecheck run has not yet been observed; build, TypeScript and on-device media-permission/storage checks remain required before release.
