# Adnan Prompt Library

A premium, offline-first Android prompt manager. Prompts, custom categories and selected media are stored on the device. No account or cloud backend is required.

## Features
- Dark mobile workspace: Library, Saved, Templates and Settings
- Local SQLite storage with automatic migrations for existing installations
- Create, edit, duplicate, favourite, delete and search prompts
- Built-in categories plus user-created custom categories
- Named collections/projects for organizing prompts by client, product or workflow
- Collection filters and collection-aware backup/restore
- Long-press multi-select with bulk favourite and bulk delete
- Tags, tag filters, newest/A–Z/most-used sorting
- Attach multiple images and videos to a prompt
- Selected media is copied into the app's private document storage, so it survives app restarts
- Image previews, fullscreen image viewing and local video playback with native fullscreen controls
- One-tap copy, copy with title, copy as Markdown, native share sheet, and interactive "Use prompt" workflow
- Fill `{{variables}}` with values, preview the completed prompt, copy it or save it as a customized prompt
- Local usage tracking so frequently used prompts can be sorted to the top
- Prompt version history: every edit saves a previous snapshot, with one-tap restore
- Starter templates and JSON backup export/import
- Custom categories, collections, prompt usage metadata and previous prompt versions are included in JSON backups
- Prompt version history remains stored locally in SQLite

## Backup limitation
The JSON backup contains prompt text, categories, collections, tags, favourites, usage metadata and prompt version history. It does **not** embed actual image/video file bytes or restore local attachment paths. Imported prompts start without media attachments; transfer media files separately if you need them on another phone.

## Stack
- Expo SDK 54, React Native 0.81, React 19 and TypeScript
- expo-sqlite for local database
- expo-image-picker for selecting images/videos
- expo-file-system for copying selected media into app-private storage
- expo-video for local video playback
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

An EAS account is needed for cloud EAS builds. The repository also has a GitHub Actions Android build workflow that creates an installable **debug APK** without an EAS token. Push to `main` or manually run **Android APK** from the Actions tab, then download the `adnan-prompt-library-debug-apk` artifact. This debug build is for device testing and is not a Play Store release-signed build.

## Verification status
The source updates are committed to GitHub. GitHub Actions validates Expo configuration, TypeScript and the Android JavaScript bundle. A separate Android APK workflow builds an installable debug APK artifact on pushes to `main`. No physical-device or runtime test has yet been completed. On-device checks are still required for SQLite migrations, collection filtering, bulk actions, version restore, media permissions, fullscreen image viewing, local video playback and file cleanup. Video playback uses `expo-video`; the JSON backup does not include the actual media file bytes.
