# Library Live Streams — implementation contract

Library Live Streams are a separate product surface from AlterSend File Transfer.

## Stream owner controls
- Create multiple named streams, each with its own private invitation/link and independent policy.
- Expiry presets: 1 minute, 1 day, 1 month (30 days), 1 year (365 days), never; custom duration from 1 minute to 10 years.
- Pause/resume delivery. Pausing freezes the remaining expiry duration; resume continues the remaining lifetime.
- Revoke/delete a stream immediately. A revoked stream must reject new reads and subscriptions.
- Change the scope and permissions at any time; increment a policy revision and require active subscribers to re-authorize against the latest revision.
- Scope choices: entire library, multiple selected categories, multiple collections, or individually selected prompts. A stream may combine category and prompt selection in a future scope version.
- Independent permissions: discover stream, view prompt titles, view prompt bodies, view media metadata, download media, copy prompt text, import prompts, import media, view version history, view favourites/usage metadata, and receive deletion events.

## Receiver controls
- Preview the stream scope and owner permissions before subscribing.
- Subscribe in view-only mode by default; import/copy/download are separate explicit grants.
- Show stream owner, policy revision, expiry, pause/revocation state, last event cursor, and connection health.
- Unsubscribe locally without affecting the owner's stream.
- A revoked/expired stream must stop new data delivery; already imported copies remain receiver-owned.

## Live protocol required (not supplied by the current AlterSend file API)
The current pinned AlterSend integration exposes file offers/downloads and peer lifecycle events. It does not expose an application-level arbitrary message channel or persistent library event subscription. Do not fake a stream by repeatedly sending snapshots.

Implement a dedicated, authenticated control/data protocol before enabling the UI's Live status:
1. STREAM_HELLO / STREAM_AUTH bind the stream ID, owner device key, recipient key, nonce, and policy revision to the encrypted peer session.
2. STREAM_SUBSCRIBE asks for the current cursor and desired capabilities. Owner re-checks the policy on every request.
3. SQLite change journal records prompt create/update/delete and metadata changes with monotonic per-device sequence numbers; each event carries stable source identity and a schema version.
4. STREAM_EVENT sends bounded deltas; STREAM_ACK advances the per-recipient cursor only after durable receiver commit.
5. Reconnect uses cursor replay, idempotent event IDs, bounded batches, backpressure, retry and gap detection.
6. Policy update, pause, expiry and revoke messages invalidate delivery immediately. A policy revision mismatch forces re-authorization.
7. Large media stays on AlterSend's separate chunked file-transfer path. Stream events carry attachment metadata and file-transfer references, not file bytes.
8. Background delivery is only available when the OS permits the app and peer transport to run. Never promise Android background delivery when the process is suspended or killed; offer foreground-live and reconnect-on-open modes until a tested background transport exists.

## Link and expiry semantics
A never-expiring invitation means the owner's access policy has no expiry. It does not guarantee that a phone is reachable forever. Direct P2P streams require the owner device to be online and reachable; a relay/cloud host would be a separate infrastructure dependency. Revoking the stream invalidates the invitation/policy even if the URL remains in a recipient's history.

## What must exist before a stream can be sent or viewed as live

A stream invitation is not a stream transport. The app must not display a green/live/connected state merely because a QR code was created or a P2P file peer connected. A working send/see flow needs all of the following:
- A persistent stream record on the owner device, with a generated share ID, policy revision, expiry, scope, and permissions.
- An authenticated receiver invitation and explicit owner approval; receiver screen must show owner identity and granted capabilities before subscription.
- A durable SQLite change journal and a message channel in the encrypted peer session. File offers alone cannot carry prompt updates, pause/revoke commands, acknowledgements, or cursor replay.
- Receiver-side stream inbox with event history, last successful sync, reconnect state, and a clear separation between viewing and importing.
- Tests for create, invite, subscribe, update, pause, resume, revoke, expiry, offline reconnect, replay, duplicate event delivery, and two-device data convergence.

Until that protocol is implemented and tested, the app should label library exchange as **snapshot transfer** and describe Live Streams as **not yet available**. Do not simulate streaming by periodically sending full snapshots; that would be bandwidth-heavy and would not provide reliable event ordering, revocation, or acknowledgements.

## Implemented foundation

The app now initializes a durable SQLite change journal and per-stream/per-recipient acknowledgement cursor table. The journal assigns monotonically increasing local sequence numbers, stable event IDs, schema version 1, bounded payloads, and supports ordered cursor-based replay in batches of up to 500 events. Acknowledgements are monotonic and cannot advance beyond the highest event recorded locally. Prompt create/update, favorite changes, and prompt deletions are recorded by the current UI paths. Imported remote snapshots are not automatically re-journaled, avoiding a basic echo loop.

This is a local persistence foundation only. No transport currently reads the journal and sends events to another device; no receiver inbox, authenticated subscription handshake, owner policy enforcement over a live message channel, or end-to-end two-device convergence test exists yet. The UI must continue to describe sharing as snapshot transfer until those pieces are complete.

## Stream Lab profiles

The app includes a local Stream Lab profile manager. A user can create multiple labs, give each a name (1–80 characters) and description (up to 500 characters), edit either field, and delete a profile. These profiles are stored in the app's SQLite database on that phone. They are organizational metadata only: creating a Stream Lab does not create a network stream, invitation, subscriber, or live delivery session.

## Current delivery status
src/sharing/streamPolicy.ts provides validated expiry, pause/resume lifetime handling, revocation and state evaluation as transport-neutral domain logic. src/sharing/streamJournal.ts now provides durable local event journaling and recipient cursors. Neither module is yet a network stream, persistent stream manager, authenticated QR-link UI, or background sync implementation. Those require the protocol above and tests against two physical Android devices.

## Offline mode (no internet)

Offline live sync is a separate transport requirement, not a setting on the current AlterSend DHT connection. The pinned AlterSend flow discovers peers through public Hyperswarm bootstrap nodes; disabling its relay does not remove that internet dependency. Therefore it must not be described as internet-free.

The first offline transport target is **same-LAN / phone-hotspot TCP**:
- Both Android devices join the same Wi-Fi network or one device hosts a phone hotspot. No internet uplink is required, but a local network link is still required.
- Discover the owner through Android local-network service discovery (mDNS/NSD) where supported; provide a QR/manual IP-and-port fallback for networks that block multicast.
- Authenticate the local socket with the already-paired device identity and a mutually authenticated Noise session. Never trust a LAN address or QR code alone as identity.
- Reuse the stream protocol, durable journal, cursor/ACK, replay, and policy checks above; transport changes must not weaken authorization.
- Detect network changes and sleep/disconnect; persist unsent events locally and replay after reconnect without duplicate application.
- Expose transport state honestly: Local network, Internet P2P, Disconnected, or Reconnecting. Do not call a peer connected until the authenticated handshake succeeds.
- Add explicit Android network permissions and lifecycle handling; test on two physical Android phones, including hotspot-with-mobile-data-off and Wi-Fi-with-router-internet-disabled.

Bluetooth is a possible later fallback for small control messages, but its throughput, discovery permissions, and background behavior make it unsuitable as the first bulk sync transport. The first release should target foreground LAN sync and reconnect-on-open; background delivery is not guaranteed.

