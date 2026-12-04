# Library Connect — AlterSend-inspired architecture

## Goal

Add private device-to-device library sharing to Adnan Prompt Library. A recipient's shared library is a separate, read-only-by-default view. Importing is an explicit copy into the recipient's own SQLite library; it never silently merges or overwrites the owner's data.

## Upstream architecture studied

The implementation direction is informed by the public AlterSend project:

- Repository: https://github.com/denislupookov/altersend
- License: Apache-2.0
- Core concepts: Hyperswarm DHT rendezvous, Noise-encrypted peer connections, per-peer control messages, chunked/resumable file transfer, remembered-device pairing, and optional blind relay fallback.
- Architecture reference: https://github.com/denislupookov/altersend/blob/main/docs/architecture.md

The upstream repository is pinned as a Git submodule at `vendor/altersend` (commit `b8d37382af080e263bdd9adab7a30f96fd46ebf6`). The app uses its `@altersend/core` and `@altersend/drive` packages through a small local package-link script; upstream files remain unmodified in the submodule. Preserve the upstream Apache-2.0 license and notices.

## Compatibility constraint

Adnan Prompt Library has been upgraded to Expo SDK 56, React 19.2.3, and React Native 0.85.3 to align with the pinned AlterSend mobile runtime. The app retains its existing local SQLite database and legacy file-system API usage while adding the Bare worklet runtime. SDK 56 uses the New Architecture. We intentionally do not add `react-native-worklets` or `react-native-reanimated` in this migration because Expo documents a Hermes V1 memory regression for those packages on SDK 56.

The P2P engine runs in an isolated Bare worklet. `src/sharing/p2pClient.ts` starts it, initializes the device secret through Expo SecureStore, and exposes the upstream typed RPC client. Android build scripts build the pinned `drive` and `core` packages, pack the worklet, and link the native addons. Do not replace the current SQLite layer.

## Target architecture

```
React Native screens
  ├─ Connect / create share / scan or enter join code
  ├─ Shared library browser (separate from My Library)
  ├─ Permission and device management
  └─ Transfer manager
        │ typed commands + progress events
Library Connect domain
  ├─ Share policies and scoped manifest filtering
  ├─ Import preview, duplicate strategy, explicit commit
  ├─ Paired-device registry and revocation state
  └─ Transfer state / retry / resume metadata
        │ typed RPC
Isolated P2P worklet adapter (planned)
  ├─ Hyperswarm DHT rendezvous
  ├─ Noise authenticated encrypted peer connection
  ├─ Mutual join-code proof; never send raw secret as discovery topic
  ├─ Control channel (offer / accept / progress / pause / cancel)
  ├─ Chunked transfer engine with integrity checks and resume bitmap
  └─ Optional blind relay fallback (user-configurable)
        │
SQLite local library + app-private media files
```

## Functional requirements

### Pairing and invitations
- Generate a cryptographically random, single-use 32-byte invitation secret.
- Render QR and copyable join code; allow scan or manual entry.
- Publish only a derived discovery topic, never the raw invitation secret.
- Authenticate both peers against the connection handshake; reject invalid or replayed proofs.
- Pair trusted devices using public-key fingerprints. Store private identity keys in platform secure storage, not SQLite or plain preferences.
- Allow device rename, forget, block, revoke, and last-seen status.
- Invitations need expiry and optional use limits. A revocation must invalidate the share policy.

### Sharing permissions
- View-only is the default.
- Grant permissions independently: view prompt text, view attachments, copy prompts, download attachments, import prompts, import media, and view version history.
- Limit the share to all prompts, selected categories, selected collections, or selected prompt IDs.
- Enforce permissions before constructing/sending a manifest and again before every requested attachment or import operation. Hiding a button is not authorization.
- The recipient cannot edit or delete the owner's source prompts. Import creates local copies only.

### Shared library
- Display the owner's library in a distinct Connected Libraries area, not in the recipient's own Library query.
- Support search, category/collection filters, prompt detail, copy (if granted), and explicit selected/all import (if granted).
- Show owner/device identity, connection status, granted permissions, share expiry, and last sync/transfer time.
- If the owner revokes access, stop new requests and invalidate the local remote-view session. Previously imported copies remain recipient-owned.

### Transfer engine
- Stream media in bounded chunks; do not load entire videos or archives into RAM.
- Hash each file and verify integrity on the receiver.
- Persist chunk completion metadata so interrupted transfers can resume.
- Show queued, connecting, direct/relay, transferring, paused, completed, failed, and cancelled states.
- Provide retry, pause/resume, cancel, and cleanup of incomplete temporary files.
- Do not claim a relay is zero-infrastructure: a relay fallback requires a reachable relay service. Direct DHT peer discovery also relies on bootstrap nodes.

### Browser receiver
- A browser-only receiver can be considered after native P2P works. It requires a browser-compatible transport path and cannot be assumed to run the native UDP DHT stack directly.

## Local data safety

- Current local prompts remain the source of truth.
- Remote manifests are transient/cache data and must not be inserted into the local prompts table.
- Imports use a preview and a transaction. Duplicate handling should support skip, import as copy, or replace only after explicit confirmation.
- Media is written to app-private storage and cleaned up if import is cancelled or integrity checks fail.
- A failed or interrupted import must not leave half-created prompt rows.

## Delivery phases

1. **Domain foundation (this change):** transport-neutral types, permission filtering, manifest validation, and architecture notes.
2. **Compatibility spike:** evaluate Bare worklet + Hyperswarm native addon support against Expo 54 / RN 0.81 on Android; document required native config and build reproducibility.
3. **Secure pairing:** invitation generation, QR/manual join, mutual authentication, paired-device management.
4. **Library sharing:** share policy UI, scoped manifest exchange, separate connected-library browsing.
5. **Transfer engine:** chunked attachments, integrity checks, pause/resume, progress and cancellation.
6. **Import workflow:** preview, selected/all import, duplicate handling, transactional writes and media restore.
7. **Hardening:** revoke/expiry tests, malformed manifest tests, permission bypass tests, airplane-mode/NAT tests, Android physical-device testing, and relay opt-in/fallback tests.

## Current implementation status

This foundation change does **not** yet establish a network connection or transfer files. A working P2P adapter and Android native build are still required. Do not label the feature as live or secure end-to-end until the transport, key storage, mutual authentication, and device tests are complete.
