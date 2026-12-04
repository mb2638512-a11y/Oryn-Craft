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
- Local usage tracking, prompt version history, starter templates and JSON backup export/import

## Backup, selective export and phone-to-phone restore
- Export only the prompts selected with long-press multi-select, the currently filtered category, or the entire library.
- Selected-prompt export is also available directly in the multi-select action bar.
- Backups are JSON files opened through the native share sheet, where the user can save them to Files/Downloads or send them to another device.
- Import a backup JSON file with the system file picker on the receiving phone.
- Full-media backups embed the available image/video attachment bytes, so imported prompts can restore their attachments into the new phone's private storage.
- Prompt text, categories, collections, tags, favourites, usage metadata and prompt version history are included. Older text-only JSON backups remain importable; they cannot recreate media bytes that were never included.
- Large libraries with many videos can produce large backup files. Keep enough free storage on both devices and transfer the JSON file using a trusted method.


## Android install and updates
Open **Settings → App updates → Check for updates** to reach the latest GitHub Release, then install its APK. Android replaces the installed app in place when the package ID and signing certificate match and the new `versionCode` is higher. This preserves app-private data; it does not require manual uninstall/reinstall.

For reliable in-place updates, the release workflow requires a persistent signing keystore:
1. Generate a dedicated **debug/testing-only** keystore and base64-encode the file.
2. In GitHub, open **Settings → Secrets and variables → Actions → New repository secret**.
3. Name it `DEBUG_KEYSTORE_BASE64` and set its value to the keystore's base64 text. Keep this same key for every future release. Never publish a production signing key or reuse this testing key for Play Store production.
4. Create and push a version tag, for example `v1.0.1`. The workflow builds a signed APK and attaches it to a prerelease on GitHub Releases.

The release workflow is intentionally blocked until the persistent signing secret is configured. This prevents publishing APKs with changing signatures that cannot update an existing installation. For each future update, increase both `expo.version` and `expo.android.versionCode` in `app.json`, then push the matching `vX.Y.Z` tag.

## Development
```bash
npm install
npx expo start
npm run typecheck
```

## CI and builds
GitHub Actions runs Expo Doctor, TypeScript checks and Android JavaScript bundling. The **Android APK** workflow creates a short-term debug APK artifact. The **Android Release** workflow creates a signed APK attached to a GitHub prerelease after the persistent signing secret is configured.

No physical-device test has been completed yet. On-device checks are still required for SQLite migrations, collection filtering, bulk actions, version restore, media permissions, fullscreen image viewing, local video playback and file cleanup.
