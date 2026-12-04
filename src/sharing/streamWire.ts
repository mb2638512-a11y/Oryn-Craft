import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import type { RendererTransferEvent } from './p2pClient';
import { applyIncomingStreamBatch } from './streamReceiver';
import type { SyncEnvelope, SyncReceipt } from './syncEngine';

type WireEnvelope = { kind: 'sync-envelope'; envelope: SyncEnvelope };
type WireReceipt = { kind: 'sync-receipt'; requestId: string; receipt: SyncReceipt };
type WireHello = { kind: 'stream-hello'; requestId: string; deviceId: string };
type WireHelloAck = { kind: 'stream-hello-ack'; requestId: string; deviceId: string };
type WireMessage = WireEnvelope | WireReceipt | WireHello | WireHelloAck;
type PendingReceipt = { peerKey: string; resolve: (receipt: SyncReceipt) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> };

const pendingReceipts = new Map<string, PendingReceipt>();
const pendingHellos = new Map<string, { peerKey: string; resolve: (deviceId: string) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();

async function ensurePeerBindingSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS stream_peer_bindings (
      remote_device_id TEXT PRIMARY KEY NOT NULL,
      peer_public_key TEXT NOT NULL UNIQUE,
      first_seen_at TEXT NOT NULL
    );
  `);
}

async function bindTrustedPeerIdentity(db: SQLite.SQLiteDatabase, remoteDeviceId: string, peerKey: string): Promise<void> {
  if (!remoteDeviceId.trim() || !/^[0-9a-f]{64}$/i.test(peerKey)) throw new Error('Invalid trusted peer identity binding.');
  await ensurePeerBindingSchema(db);
  await db.withTransactionAsync(async () => {
    const byDevice = await db.getFirstAsync<{ peer_public_key: string }>('SELECT peer_public_key FROM stream_peer_bindings WHERE remote_device_id=?', remoteDeviceId);
    const byKey = await db.getFirstAsync<{ remote_device_id: string }>('SELECT remote_device_id FROM stream_peer_bindings WHERE peer_public_key=?', peerKey.toLowerCase());
    if ((byDevice && byDevice.peer_public_key.toLowerCase() !== peerKey.toLowerCase()) || (byKey && byKey.remote_device_id !== remoteDeviceId)) {
      throw new Error('This trusted device identity is already bound to another ORYN device ID.');
    }
    await db.runAsync('INSERT OR IGNORE INTO stream_peer_bindings(remote_device_id,peer_public_key,first_seen_at) VALUES(?,?,?)', remoteDeviceId, peerKey.toLowerCase(), new Date().toISOString());
  });
}

function parseWireMessage(payload: string): WireMessage {
  if (typeof payload !== 'string' || payload.length < 1 || payload.length > 60_000) throw new Error('Invalid stream wire payload size.');
  let value: unknown;
  try { value = JSON.parse(payload); } catch { throw new Error('Stream wire payload is not valid JSON.'); }
  if (!value || typeof value !== 'object') throw new Error('Stream wire payload has an invalid shape.');
  const message = value as Partial<WireMessage>;
  if (message.kind === 'sync-envelope' && message.envelope && typeof message.envelope === 'object') return message as WireEnvelope;
  if (message.kind === 'sync-receipt' && typeof (message as WireReceipt).requestId === 'string' && (message as WireReceipt).receipt) return message as WireReceipt;
  if (message.kind === 'stream-hello' && typeof (message as WireHello).requestId === 'string' && typeof (message as WireHello).deviceId === 'string') return message as WireHello;
  if (message.kind === 'stream-hello-ack' && typeof (message as WireHelloAck).requestId === 'string' && typeof (message as WireHelloAck).deviceId === 'string') return message as WireHelloAck;
  throw new Error('Unsupported ORYN stream wire message.');
}

/** Exchange stable ORYN app device IDs over the authenticated AlterSend session. */
export async function exchangeStreamIdentity(
  peerKey: string,
  localDeviceId: string,
  send: (peerKey: string, messageId: string, payload: string) => Promise<boolean>,
  timeoutMs = 12_000,
): Promise<string> {
  const requestId = Crypto.randomUUID();
  const payload = JSON.stringify({ kind: 'stream-hello', requestId, deviceId: localDeviceId } satisfies WireHello);
  return await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => { pendingHellos.delete(requestId); reject(new Error('Timed out waiting for the trusted device identity.')); }, timeoutMs);
    pendingHellos.set(requestId, { peerKey: peerKey.toLowerCase(), resolve, reject, timer });
    void send(peerKey, requestId, payload).then(delivered => {
      if (!delivered) {
        const pending = pendingHellos.get(requestId);
        if (pending) { clearTimeout(pending.timer); pendingHellos.delete(requestId); reject(new Error('Peer is not currently connected.')); }
      }
    }).catch(error => {
      const pending = pendingHellos.get(requestId);
      if (pending) { clearTimeout(pending.timer); pendingHellos.delete(requestId); reject(error instanceof Error ? error : new Error(String(error))); }
    });
  });
}

/** Wait for the receiver's durable SQLite commit ACK, not merely transport enqueue. */
export async function exchangeStreamEnvelope(
  peerKey: string,
  envelope: SyncEnvelope,
  send: (peerKey: string, messageId: string, payload: string) => Promise<boolean>,
  timeoutMs = 20_000,
): Promise<SyncReceipt> {
  const messageId = Crypto.randomUUID();
  const payload = JSON.stringify({ kind: 'sync-envelope', envelope } satisfies WireEnvelope);
  if (payload.length > 60_000) throw new Error('Sync batch exceeds the 60 KB AlterSend control-message limit; reduce the batch size.');
  return await new Promise<SyncReceipt>((resolve, reject) => {
    const timer = setTimeout(() => { pendingReceipts.delete(messageId); reject(new Error('Timed out waiting for the receiver durable ACK. The batch remains queued for retry.')); }, timeoutMs);
    pendingReceipts.set(messageId, { peerKey: peerKey.toLowerCase(), resolve, reject, timer });
    void send(peerKey, messageId, payload).then(delivered => {
      if (!delivered) {
        const pending = pendingReceipts.get(messageId);
        if (pending) { clearTimeout(pending.timer); pendingReceipts.delete(messageId); reject(new Error('Peer is no longer connected; sync batch remains queued.')); }
      }
    }).catch(error => {
      const pending = pendingReceipts.get(messageId);
      if (pending) { clearTimeout(pending.timer); pendingReceipts.delete(messageId); reject(error instanceof Error ? error : new Error(String(error))); }
    });
  });
}

/** Authenticated incoming message dispatcher. Data events are committed before ACK. */
export async function handleIncomingStreamWireMessage(
  db: SQLite.SQLiteDatabase,
  localDeviceId: string,
  peerKey: string,
  event: Extract<RendererTransferEvent, { type: 'oryn-stream-message' }>,
  send: (peerKey: string, messageId: string, payload: string) => Promise<boolean>,
): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/i.test(peerKey) || event.peer?.toLowerCase() !== peerKey.toLowerCase()) {
    throw new Error('Stream message peer identity did not match the authenticated AlterSend session.');
  }
  const message = parseWireMessage(event.payload);
  if (message.kind === 'stream-hello') {
    if (!message.deviceId.trim() || message.deviceId === localDeviceId) throw new Error('Invalid remote ORYN device identity.');
    await bindTrustedPeerIdentity(db, message.deviceId, peerKey);
    const response = JSON.stringify({ kind: 'stream-hello-ack', requestId: message.requestId, deviceId: localDeviceId } satisfies WireHelloAck);
    if (!(await send(peerKey, Crypto.randomUUID(), response))) throw new Error('Could not reply to trusted device identity handshake.');
    return true;
  }
  if (message.kind === 'stream-hello-ack') {
    const pending = pendingHellos.get(message.requestId);
    if (!pending || pending.peerKey !== peerKey.toLowerCase()) return false;
    if (!message.deviceId.trim() || message.deviceId === localDeviceId) throw new Error('Remote ORYN device identity is invalid.');
    await bindTrustedPeerIdentity(db, message.deviceId, peerKey);
    clearTimeout(pending.timer);
    pendingHellos.delete(message.requestId);
    pending.resolve(message.deviceId);
    return true;
  }
  if (message.kind === 'sync-envelope') {
    const envelope = message.envelope;
    if (envelope.protocol !== 'oryn-sync' || envelope.protocolVersion !== 1 || envelope.receiverDeviceId !== localDeviceId || envelope.senderDeviceId === localDeviceId) {
      throw new Error('Sync envelope is not addressed to this device.');
    }
    await bindTrustedPeerIdentity(db, envelope.senderDeviceId, peerKey);
    const receipt = await applyIncomingStreamBatch(db, envelope, localDeviceId);
    const response = JSON.stringify({ kind: 'sync-receipt', requestId: event.messageId, receipt } satisfies WireReceipt);
    if (!(await send(peerKey, Crypto.randomUUID(), response))) throw new Error('The event was committed, but its ACK could not be sent. It will be acknowledged when the sender retries.');
    return true;
  }
  const pending = pendingReceipts.get(message.requestId);
  if (!pending || pending.peerKey !== peerKey.toLowerCase()) return false;
  const receipt = message.receipt;
  if (!Number.isSafeInteger(receipt.committedThroughSeq) || receipt.committedThroughSeq < 0 ||
      !Array.isArray(receipt.acceptedEventIds) || receipt.acceptedEventIds.length > 500 ||
      receipt.acceptedEventIds.some(id => typeof id !== 'string' || id.length > 128)) {
    throw new Error('Remote durable ACK is malformed.');
  }
  clearTimeout(pending.timer);
  pendingReceipts.delete(message.requestId);
  pending.resolve(receipt);
  return true;
}
