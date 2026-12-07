# Legacy offline-sync design — not active

The transport-priority, Nearby Connections, Wi-Fi Direct, Bluetooth and local peer sync flows described in this older design are not part of the active ORYN Craft release.

Current supported behavior:
- Firebase provides the shared account identity.
- Supabase stores the cloud prompt library and creator data.
- Web and Android access the same cloud records.
- Cross-device synchronization requires a working internet connection to the configured backend.

Do not claim offline peer-to-peer sync, instant nearby sync or durable background sync until those systems are reimplemented and tested on real devices.
