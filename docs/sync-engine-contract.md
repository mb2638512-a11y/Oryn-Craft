# Legacy sync-engine contract — not active

This document described an earlier local journal and AlterSend-based sync prototype. Those transport and receiver modules are not part of the active ORYN Craft release.

The currently supported cross-device data path is Firebase Authentication → Supabase Third-Party Auth → Supabase Postgres/Realtime, with media operations routed through the authenticated Cloudflare Worker.

Do not expose or advertise P2P, Nearby Connections, Wi-Fi Direct, Bluetooth or background peer sync as available product features without a separately reviewed implementation and real-device acceptance tests.
