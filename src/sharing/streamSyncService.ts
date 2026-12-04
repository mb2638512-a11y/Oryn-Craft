import * as SQLite from 'expo-sqlite';
import { OrynSyncEngine, type SyncPeer, type SyncTransportAdapter } from './syncEngine';
import { acknowledgeStreamJournalCursor, getStreamJournalCursor, readStreamJournalBatch } from './streamJournal';
import { exchangeStreamEnvelope } from './streamWire';
import { libraryP2P } from './p2pClient';

/** All Stream Labs share the ORYN library journal; lab membership controls which peers may subscribe. */
export const ORYN_LIBRARY_STREAM_ID = 'oryn-library-live-v1';

export async function syncLibraryWithTrustedPeer(
  db: SQLite.SQLiteDatabase,
  localDeviceId: string,
  remoteDeviceId: string,
  peerKey: string,
  send: (peerKey: string, messageId: string, payload: string) => Promise<boolean>,
): Promise<{ sentEvents: number; acknowledgedThroughSeq: number; queued: boolean }> {
  const peer: SyncPeer = { deviceId: remoteDeviceId, displayName: 'Trusted device', paired: true };
  const adapter: SyncTransportAdapter = {
    transport: 'internet',
    async isPeerReachable(candidate) { return candidate.deviceId === remoteDeviceId && libraryP2P.isPeerConnected(peerKey); },
    async exchange(_peer, envelope) { return exchangeStreamEnvelope(peerKey, envelope, send); },
  };
  const engine = new OrynSyncEngine({
    localDeviceId,
    streamId: ORYN_LIBRARY_STREAM_ID,
    batchSize: 20,
    journal: {
      getCursor: (streamId, peerDeviceId) => getStreamJournalCursor(db, streamId, peerDeviceId),
      readBatch: (afterSeq, limit) => readStreamJournalBatch(db, afterSeq, limit),
      acknowledge: (streamId, peerDeviceId, seq) => acknowledgeStreamJournalCursor(db, streamId, peerDeviceId, seq),
    },
    adapters: [adapter],
    async authenticatePeer(candidate) { return candidate.paired && candidate.deviceId === remoteDeviceId; },
  });
  const result = await engine.syncPeer(peer);
  return { sentEvents: result.sentEvents, acknowledgedThroughSeq: result.acknowledgedThroughSeq, queued: result.queued };
}
