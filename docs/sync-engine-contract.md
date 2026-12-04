# Integrated Sync Engine contract

The orchestration layer in `src/sharing/syncEngine.ts` is transport-neutral. Native adapters implement `SyncTransportAdapter`; they must report a peer reachable only after discovery and must perform authenticated encrypted exchange. The engine refuses unpaired peers and calls the authentication gate before reading/sending journal data.

## Adapter contract

- `isPeerReachable(peer)`: true only for a live connection to this exact paired peer.
- `exchange(peer, envelope)`: send one bounded event batch and return the highest contiguous sequence durably applied by the receiver.
- The receiver must deduplicate by `eventId`, apply changes idempotently, and persist before acknowledging.
- The sender advances its durable cursor only to the returned contiguous committed sequence.
- If no adapter can reach the peer, the engine returns `queued: true`; it does not claim delivery.

## Important implementation boundary

This commit provides orchestration contracts and the sender pump, not native Android radio implementations, receiver-side apply logic, cryptographic handshake, background scheduling, or a tested product-ready offline transport. Those must be supplied by adapters and verified on physical devices before offline sync is advertised as complete.
