/**
 * ORYN Craft automatic connectivity policy.
 *
 * This module is deliberately platform-neutral. Native adapters report whether
 * a peer is actually reachable over each transport; merely having Wi-Fi or
 * mobile data enabled is not enough to mark a transport available.
 */

export type SyncTransport =
  | 'internet'
  | 'local-network'
  | 'nearby-connections'
  | 'wifi-direct'
  | 'bluetooth'
  | 'queued-offline';

export interface TransportAvailability {
  /** Authenticated peer/session is reachable through the internet relay. */
  internetPeerReachable: boolean;
  /** Authenticated peer is reachable on the same LAN or phone hotspot. */
  localNetworkPeerReachable: boolean;
  /** Google Nearby Connections has an authenticated peer connection. */
  nearbyPeerReachable: boolean;
  /** A direct Wi-Fi P2P socket to the authenticated peer is ready. */
  wifiDirectPeerReachable: boolean;
  /** A Bluetooth socket to the authenticated peer is ready. */
  bluetoothPeerReachable: boolean;
}

export interface TransportDecision {
  transport: SyncTransport;
  fallbackOrder: SyncTransport[];
  reason: string;
}

const FALLBACK_ORDER: Array<Exclude<SyncTransport, 'queued-offline'>> = [
  'internet',
  'local-network',
  'nearby-connections',
  'wifi-direct',
  'bluetooth',
];

const REASONS: Record<Exclude<SyncTransport, 'queued-offline'>, string> = {
  internet: 'The paired device is reachable through the internet transport.',
  'local-network': 'The paired device is reachable on the same Wi-Fi or hotspot network.',
  'nearby-connections': 'A nearby peer connection is ready; the platform selects its available radio.',
  'wifi-direct': 'A direct Wi-Fi peer connection is ready without a router or hotspot.',
  bluetooth: 'A Bluetooth peer connection is ready; sync will prefer small batches.',
};

/**
 * Selects the highest-priority transport that has a real peer connection.
 * Internet availability alone never wins unless the paired peer is reachable.
 */
export function selectSyncTransport(
  availability: TransportAvailability,
): TransportDecision {
  const available: Record<Exclude<SyncTransport, 'queued-offline'>, boolean> = {
    internet: availability.internetPeerReachable,
    'local-network': availability.localNetworkPeerReachable,
    'nearby-connections': availability.nearbyPeerReachable,
    'wifi-direct': availability.wifiDirectPeerReachable,
    bluetooth: availability.bluetoothPeerReachable,
  };

  const selected = FALLBACK_ORDER.find(
    (transport) => available[transport as Exclude<SyncTransport, 'queued-offline'>],
  );

  if (!selected) {
    return {
      transport: 'queued-offline',
      fallbackOrder: [...FALLBACK_ORDER, 'queued-offline'],
      reason: 'No peer link is currently available. Keep changes in the durable local queue and retry when connectivity returns.',
    };
  }

  return {
    transport: selected,
    fallbackOrder: [...FALLBACK_ORDER, 'queued-offline'],
    reason: REASONS[selected],
  };
}

/** True when the selected transport should be treated as bandwidth-constrained. */
export function isLowBandwidthTransport(transport: SyncTransport): boolean {
  return transport === 'bluetooth' || transport === 'queued-offline';
}
