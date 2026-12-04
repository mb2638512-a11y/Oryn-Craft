# Transfer modes and Library Streams boundary

## Product boundary
- Library Live Streams are exclusively for the Adnan Prompt Library database: prompts, categories, collections, versions, permitted metadata and tombstones.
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
