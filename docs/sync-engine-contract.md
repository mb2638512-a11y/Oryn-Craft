# Integrated Sync Engine contract

The orchestration layer in `src/sharing/syncEngine.ts` is transport-neutral. Native adapters implement `SyncTransportAdapter`; they must report a peer reachable only after discovery and must perform authenticated encrypted exchange. The engine refuses unpaired peers and calls the authentication gate before reading/sending journal data.

## Adapter contract

- `isPeerReachable(peer)`: true only for a live connection to this exact paired peer.
- `exchange(peer, envelope)`: send one bounded event batch and return the highest contiguous sequence durably applied by the receiver.
- The receiver must deduplicate by `eventId`, apply changes idempotently, and persist before acknowledging.
- The sender advances its durable cursor only to the returned contiguous committed sequence.
- If no adapter can reach the peer, the engine returns `queued: true`; it does not claim delivery.

## Receiver implementation

`src/sharing/streamReceiver.ts` now provides `applyIncomingStreamBatch(db, envelope, localDeviceId)` and `ensureStreamReceiverSchema(db)`.

- Checks protocol version, target device identity, sender identity, event schema, sequence and payload bounds.
- Applies prompt upserts using the existing `prompts`, `custom_categories`, `collections`, and `prompt_tombstones` schema.
- Uses source-device + source-prompt identity to avoid duplicate prompt rows.
- Uses timestamp-based newer-wins conflict handling; a newer/equal tombstone prevents stale prompt resurrection.
- Stores received event IDs and the sender cursor in the same SQLite transaction as prompt mutations.
- Returns a durable ACK only after the transaction commits.
- Incoming media references are intentionally not copied: journal events currently contain attachment metadata only, not transferred media bytes.

The receiver is wired to `streamWire.ts`, which receives authenticated AlterSend control-channel messages and sends a receipt only after the SQLite transaction commits. `streamSyncService.ts` adapts the local journal and `OrynSyncEngine` to the AlterSend control channel. A stable device-ID hello exchange binds the app-level device ID to the paired AlterSend public key.

## Important implementation boundary

Stream Lab invitations and subscriber membership are persisted locally. Each lab shares a persistent AlterSend rendezvous topic with an explicitly approved trusted device. A foreground retry loop and Expo BackgroundTask/WorkManager retry are registered; WorkManager is deferrable, network-constrained and has a 15-minute minimum interval, so this is not instant or guaranteed background delivery. The current sync adapter is still AlterSend/Hyperswarm; Nearby Connections, Wi-Fi Direct, Bluetooth, end-to-end convergence tests, and policy enforcement on each event remain incomplete.
