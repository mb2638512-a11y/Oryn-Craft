import {
  selectSyncTransport,
  type SyncTransport,
  type TransportAvailability,
} from './connectivityPolicy';
import type { StreamJournalEvent } from './streamJournal';

export interface SyncPeer {
  deviceId: string;
  displayName: string;
  paired: boolean;
}

export interface SyncEnvelope {
  protocol: 'oryn-sync';
  protocolVersion: 1;
  streamId: string;
  senderDeviceId: string;
  receiverDeviceId: string;
  afterSeq: number;
  events: StreamJournalEvent[];
}

export interface SyncReceipt {
  /** Highest contiguous sender sequence durably committed by the receiver. */
  committedThroughSeq: number;
  acceptedEventIds: string[];
}

export interface SyncTransportAdapter {
  readonly transport: Exclude<SyncTransport, 'queued-offline'>;
  isPeerReachable(peer: SyncPeer): Promise<boolean>;
  exchange(peer: SyncPeer, envelope: SyncEnvelope): Promise<SyncReceipt>;
}

export interface SyncJournalPort {
  getCursor(streamId: string, peerDeviceId: string): Promise<number>;
  readBatch(afterSeq: number, limit: number): Promise<StreamJournalEvent[]>;
  acknowledge(streamId: string, peerDeviceId: string, seq: number): Promise<void>;
}

export interface SyncEngineOptions {
  localDeviceId: string;
  streamId: string;
  batchSize?: number;
  journal: SyncJournalPort;
  adapters: SyncTransportAdapter[];
  getAvailability(): Promise<Omit<TransportAvailability,
    'internetPeerReachable' | 'localNetworkPeerReachable' |
    'nearbyPeerReachable' | 'wifiDirectPeerReachable' |
    'bluetoothPeerReachable'>>;
  /** Must authenticate the peer before any journal payload is exchanged. */
  authenticatePeer(peer: SyncPeer): Promise<boolean>;
  onTransportChange?(transport: SyncTransport, detail: string): void;
  onError?(error: Error): void;
}

export interface SyncRunResult {
  transport: SyncTransport;
  sentEvents: number;
  acknowledgedThroughSeq: number;
  queued: boolean;
}

/**
 * Coordinates already-implemented native transports. This class intentionally
 * does not pretend to provide radio discovery or cryptography: adapters must
 * establish an authenticated, encrypted session before exchange() is called.
 */
export class OrynSyncEngine {
  private running = false;
  private stopped = false;
  private readonly batchSize: number;

  constructor(private readonly options: SyncEngineOptions) {
    if (!options.localDeviceId.trim()) throw new Error('A local device identity is required.');
    if (!options.streamId.trim()) throw new Error('A sync stream ID is required.');
    this.batchSize = options.batchSize ?? 100;
    if (!Number.isSafeInteger(this.batchSize) || this.batchSize < 1 || this.batchSize > 500) {
      throw new Error('Sync batch size must be between 1 and 500.');
    }
  }

  stop(): void {
    this.stopped = true;
  }

  async syncPeer(peer: SyncPeer): Promise<SyncRunResult> {
    if (this.running) throw new Error('A sync run is already active.');
    if (!peer.paired) throw new Error('This device has not been paired.');
    if (peer.deviceId === this.options.localDeviceId) throw new Error('Cannot sync a device with itself.');
    this.running = true;
    this.stopped = false;

    try {
      if (!(await this.options.authenticatePeer(peer))) {
        throw new Error('Peer authentication failed; no library data was sent.');
      }

      const availability: TransportAvailability = {
        internetPeerReachable: false,
        localNetworkPeerReachable: false,
        nearbyPeerReachable: false,
        wifiDirectPeerReachable: false,
        bluetoothPeerReachable: false,
      };
      for (const adapter of this.options.adapters) {
        const reachable = await adapter.isPeerReachable(peer).catch(() => false);
        if (reachable) {
          if (adapter.transport === 'internet') availability.internetPeerReachable = true;
          if (adapter.transport === 'local-network') availability.localNetworkPeerReachable = true;
          if (adapter.transport === 'nearby-connections') availability.nearbyPeerReachable = true;
          if (adapter.transport === 'wifi-direct') availability.wifiDirectPeerReachable = true;
          if (adapter.transport === 'bluetooth') availability.bluetoothPeerReachable = true;
        }
      }

      const decision = selectSyncTransport(availability);
      this.options.onTransportChange?.(decision.transport, decision.reason);
      if (decision.transport === 'queued-offline') {
        return { transport: decision.transport, sentEvents: 0, acknowledgedThroughSeq: await this.options.journal.getCursor(this.options.streamId, peer.deviceId), queued: true };
      }

      const adapter = this.options.adapters.find(item => item.transport === decision.transport);
      if (!adapter) throw new Error('The selected sync transport has no registered adapter.');

      let cursor = await this.options.journal.getCursor(this.options.streamId, peer.deviceId);
      let sentEvents = 0;
      while (!this.stopped) {
        const events = await this.options.journal.readBatch(cursor, this.batchSize);
        if (!events.length) break;
        const envelope: SyncEnvelope = {
          protocol: 'oryn-sync',
          protocolVersion: 1,
          streamId: this.options.streamId,
          senderDeviceId: this.options.localDeviceId,
          receiverDeviceId: peer.deviceId,
          afterSeq: cursor,
          events,
        };
        const receipt = await adapter.exchange(peer, envelope);
        const lastSent = events[events.length - 1].seq;
        if (!Number.isSafeInteger(receipt.committedThroughSeq) ||
            receipt.committedThroughSeq < cursor ||
            receipt.committedThroughSeq > lastSent) {
          throw new Error('Peer returned an invalid durable acknowledgement cursor.');
        }
        if (receipt.committedThroughSeq === cursor) break;
        await this.options.journal.acknowledge(this.options.streamId, peer.deviceId, receipt.committedThroughSeq);
        cursor = receipt.committedThroughSeq;
        sentEvents += events.filter(event => event.seq <= cursor).length;
        if (receipt.committedThroughSeq < lastSent) break;
      }

      return { transport: decision.transport, sentEvents, acknowledgedThroughSeq: cursor, queued: false };
    } catch (cause) {
      const error = cause instanceof Error ? cause : new Error(String(cause));
      this.options.onError?.(error);
      throw error;
    } finally {
      this.running = false;
    }
  }
}
