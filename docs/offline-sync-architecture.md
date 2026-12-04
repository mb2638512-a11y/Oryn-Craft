# ORYN Craft — automatic online/offline sync architecture

## Product guarantee

ORYN Craft must never require internet, a shared router, or a phone hotspot for two nearby Android devices to exchange changes. It uses the best **working peer-to-peer route** available. If no physical or network path exists, each phone keeps a durable local journal and resumes later; instant delivery is physically impossible while every communication path is unavailable.

A network being enabled is not proof that the other phone is reachable. A route is eligible only after authenticated peer discovery and a usable connection.

## Eight delivery phases

1. **Capability and peer detection** — inspect internet reachability, local LAN/hotspot, Google Nearby Connections, Wi-Fi Direct, and Bluetooth. Report actual peer reachability, not just radio state.
2. **Automatic transport selection** — prefer internet when the paired peer is reachable; otherwise local LAN/hotspot; then Nearby Connections; then direct Wi-Fi P2P; then Bluetooth. If none is ready, select durable offline queue.
3. **Discovery and pairing** — discover nearby ORYN installations; support QR/manual pairing when automatic discovery is unavailable. Pairing requires explicit approval on both devices.
4. **Identity and security** — bind a stable device identity to the paired peer, authenticate each session, encrypt transport, reject unpaired devices, and support revoke/forget.
5. **Durable change journal** — append create/update/delete events in the same logical transaction as local edits where possible; include event ID, origin device, entity ID, schema version and timestamp.
6. **Bidirectional delivery** — send bounded batches, deduplicate by event ID, apply idempotently, ACK only after durable receiver commit, and replay after reconnect.
7. **Conflict and media recovery** — use deterministic conflict metadata and a visible conflict policy; transfer attachments by content hash with resumable chunks. Deletions use tombstones so stale peers cannot resurrect deleted records.
8. **Verification and release** — test two real Android phones in online, same-router, hotspot-without-internet, Wi-Fi Direct, Bluetooth-only, interrupted-transfer, airplane-mode and no-link-then-reconnect scenarios. Publish only what passed.

## Transport roles

| Route | Purpose | Internet required |
|---|---|---:|
| Internet peer session | Fast sync over an available relay/server route | Yes |
| Local network | Direct TCP between devices on the same Wi-Fi/hotspot | No |
| Google Nearby Connections | Nearby device discovery and payload exchange over supported radios | No |
| Wi-Fi Direct | Direct Wi-Fi P2P when no access point exists | No |
| Bluetooth | Last-resort nearby sync, initially metadata/small batches | No |
| Durable local queue | Preserve edits until any route becomes available | No |

Google Nearby Connections is a strong Android offline adapter because it abstracts Bluetooth and Wi-Fi transports. Wi-Fi Direct remains a native fallback and supports direct device communication without an access point. The app must not silently assume every handset or Android build supports every radio mode.

## Existing foundation

- Snapshot export/import remains a manual one-time transfer and is not live sync.
- `stream_change_journal` and peer cursors are an initial durable event-log foundation.
- The existing AlterSend/Hyperswarm integration is an internet/network P2P path; it is not proof of no-internet local transport.
- `src/sharing/connectivityPolicy.ts` defines a testable, transport-neutral priority selector. Native discovery/adapters and the sync pump are still separate implementation work.

## Acceptance criteria

- Editing while completely disconnected never loses a local change.
- Two paired phones sync without internet when at least one supported local radio path is available.
- The UI names the active transport and never labels a queued event as synced.
- ACKs advance only after receiver commit; reconnect resumes from the last durable ACK.
- Duplicate delivery does not duplicate prompts or media.
- Delete tombstones propagate and prevent stale resurrection.
- Unpaired devices cannot read or inject library data.
- A no-link state is described honestly as **Queued — waiting for a connection**, not as connected/offline-live.
