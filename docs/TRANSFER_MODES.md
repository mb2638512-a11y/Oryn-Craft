# Transfer modes and Library Streams boundary

## Product boundary
- Library Live Streams are exclusively for the ORYN Craft Craft database: prompts, categories, collections, versions, permitted metadata and tombstones.
- A stream cannot enumerate or watch Android shared storage, camera roll, downloads, documents, or arbitrary phone files.
- AlterSend File Transfer is a separate feature for arbitrary files and media. It uses AlterSend's file offers/downloads and does not create a library subscription.

## Transfer source modes
1. Library transfer: create a policy-filtered library snapshot and offer its manifest plus referenced media through AlterSend. Receiver reviews and merges the library snapshot.
2. Phone files: choose files from Android's system document picker, send them as ordinary AlterSend files, and receive them into the app's isolated inbox. They are not added to the prompt library automatically.
3. Both modes can run over the same peer connection, but their manifests, consent screens and receiver workflows remain separate.

## Current UI/implementation
- App.tsx now exposes a dedicated Phone files tab, uses Android's document picker, sends chosen files through libraryP2P.shareFiles, identifies incoming non-library file offers, and lets the receiver download them separately.
- The existing library share tab continues to send only the library manifest and prompt attachments covered by the library permissions.
- src/sharing/streamPolicy.ts is transport-neutral expiry/pause/revoke policy logic. It is not yet an active event-stream implementation or persistent link manager.
- Before releasing, validate send/receive in both directions between two physical Android devices, including mixed incoming transfers, large files, pause/resume, disconnect/reconnect and duplicate filenames.


## ORYN Craft Craft Workspace on the receiving phone
- Phone-file transfers are stored under the app's private on-device `ORYN Craft Craft Workspace/` directory, not a temporary cache folder.
- Incoming files are automatically sorted by extension into `Documents`, `Images`, `Videos`, `Audio`, `Archives`, `Code`, or `Other`. The workspace also provisions `Inbox`, `Projects`, `Backups`, `Exports`, and `Library Transfers`.
- The app includes a Workspace browser in Settings so users can list received files and open/share them with compatible phone apps.
- The existing prompt database remains in Expo SQLite app storage; prompt attachments remain in the app's managed media directory. The workspace is the durable home for ordinary received files and separate library-transfer staging.
- The app no longer imposes the previous 1,000-file / 1 GB aggregate limit or 512 MB per-file validation limit. Transfers use AlterSend's chunked file transport. Actual transfer size/count is bounded by available device storage, Android process resources, file-system limits and the network/relay path; this is not a promise of physically unlimited capacity.
- This workspace currently lives in app-private storage. It is on the phone and persists across normal app restarts, but users should export/share important files or back up their library before uninstalling or clearing app data.
