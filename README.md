# Adnan Prompt Library

A premium, offline-first Android prompt manager. Prompt data is stored locally in SQLite; the app does not require an account or cloud backend.

## Current features
- Dark, mobile-first workspace with Library, Saved, Templates and Settings tabs
- Local SQLite database with automatic tags-column migration for existing installs
- Create and edit prompts, duplicate prompts, delete prompts
- Categories, comma-separated tags, tag quick-filters, search and sorting
- Favourites and one-tap clipboard copy
- Prompt detail view with copy, edit, duplicate, save and delete actions
- Starter prompt templates
- JSON backup export through the native share sheet
- Import JSON backup from clipboard
- Offline-first data model; no remote service required

## Stack
- Expo SDK 54, React Native 0.81, React 19 and TypeScript
- expo-sqlite for local persistence
- expo-clipboard for clipboard actions

## Run
```bash
npm install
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

## Backup format
Export creates JSON containing `app`, `version`, `exportedAt` and a `prompts` array. To import, copy a valid exported JSON object to the device clipboard and choose **Import from clipboard** in Settings. Imported prompts are appended; they are not merged or deduplicated automatically.

## Verification status
Source files have been committed to GitHub. The app has not yet been installed or runtime-tested on a physical Android device; build and device verification remain required before release.
