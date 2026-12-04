import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';

export type StreamJournalOperation = 'upsert' | 'delete';

export interface StreamJournalInput {
  originDeviceId: string;
  entityId: string;
  operation: StreamJournalOperation;
  payload: Record<string, unknown>;
  occurredAt?: string;
}

export interface StreamJournalEvent extends StreamJournalInput {
  seq: number;
  eventId: string;
  schemaVersion: 1;
  occurredAt: string;
}

interface StoredJournalRow {
  seq: number;
  event_id: string;
  schema_version: number;
  origin_device_id: string;
  entity_id: string;
  operation: StreamJournalOperation;
  payload_json: string;
  occurred_at: string;
}

export async function ensureStreamJournalSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS stream_change_journal (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id TEXT NOT NULL UNIQUE,
      schema_version INTEGER NOT NULL,
      origin_device_id TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      operation TEXT NOT NULL CHECK(operation IN ('upsert','delete')),
      payload_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_stream_journal_device_seq
      ON stream_change_journal(origin_device_id, seq);
    CREATE TABLE IF NOT EXISTS stream_peer_cursors (
      stream_id TEXT NOT NULL,
      peer_device_id TEXT NOT NULL,
      last_ack_seq INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(stream_id, peer_device_id)
    );
  `);
}

export async function appendStreamJournalEvent(
  db: SQLite.SQLiteDatabase,
  input: StreamJournalInput,
): Promise<StreamJournalEvent> {
  const originDeviceId = input.originDeviceId.trim();
  const entityId = input.entityId.trim();
  if (!originDeviceId || !entityId) throw new Error('A source device ID and entity ID are required.');
  if (input.operation !== 'upsert' && input.operation !== 'delete') throw new Error('Unsupported stream journal operation.');
  const payloadJson = JSON.stringify(input.payload);
  if (payloadJson.length > 256_000) throw new Error('Stream journal event exceeds the 256 KB payload limit.');
  const occurredAt = input.occurredAt || new Date().toISOString();
  if (!Number.isFinite(Date.parse(occurredAt))) throw new Error('Stream journal timestamp is invalid.');
  const eventId = Crypto.randomUUID();
  const result = await db.runAsync(
    'INSERT INTO stream_change_journal(event_id,schema_version,origin_device_id,entity_id,operation,payload_json,occurred_at) VALUES(?,?,?,?,?,?,?)',
    eventId, 1, originDeviceId, entityId, input.operation, payloadJson, occurredAt,
  );
  return { seq: result.lastInsertRowId, eventId, schemaVersion: 1, originDeviceId, entityId, operation: input.operation, payload: input.payload, occurredAt };
}

export async function readStreamJournalBatch(
  db: SQLite.SQLiteDatabase,
  afterSeq: number,
  limit = 100,
): Promise<StreamJournalEvent[]> {
  if (!Number.isSafeInteger(afterSeq) || afterSeq < 0) throw new Error('Journal cursor must be a non-negative integer.');
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new Error('Journal batch size must be between 1 and 500.');
  const rows = await db.getAllAsync<StoredJournalRow>(
    'SELECT seq,event_id,schema_version,origin_device_id,entity_id,operation,payload_json,occurred_at FROM stream_change_journal WHERE seq>? ORDER BY seq ASC LIMIT ?',
    afterSeq, limit,
  );
  return rows.map(row => {
    if (row.schema_version !== 1) throw new Error('Unsupported stream journal schema version: ' + row.schema_version);
    let payload: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(row.payload_json);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid payload shape');
      payload = parsed as Record<string, unknown>;
    } catch {
      throw new Error('A stored stream journal event is invalid and cannot be replayed.');
    }
    return {
      seq: row.seq, eventId: row.event_id, schemaVersion: 1,
      originDeviceId: row.origin_device_id, entityId: row.entity_id,
      operation: row.operation, payload, occurredAt: row.occurred_at,
    };
  });
}

export async function acknowledgeStreamJournalCursor(
  db: SQLite.SQLiteDatabase,
  streamId: string,
  peerDeviceId: string,
  acknowledgedSeq: number,
): Promise<void> {
  const stream = streamId.trim();
  const peer = peerDeviceId.trim();
  if (!stream || !peer) throw new Error('A stream ID and peer device ID are required.');
  if (!Number.isSafeInteger(acknowledgedSeq) || acknowledgedSeq < 0) throw new Error('Acknowledgement cursor is invalid.');
  await db.withTransactionAsync(async () => {
    const max = await db.getFirstAsync<{ max_seq: number | null }>('SELECT MAX(seq) AS max_seq FROM stream_change_journal');
    const current = await db.getFirstAsync<{ last_ack_seq: number }>(
      'SELECT last_ack_seq FROM stream_peer_cursors WHERE stream_id=? AND peer_device_id=?', stream, peer,
    );
    const maximum = max?.max_seq ?? 0;
    const previous = current?.last_ack_seq ?? 0;
    if (acknowledgedSeq > maximum) throw new Error('Cannot acknowledge journal events that have not been created.');
    if (acknowledgedSeq < previous) throw new Error('A stream acknowledgement cannot move backwards.');
    await db.runAsync(
      'INSERT INTO stream_peer_cursors(stream_id,peer_device_id,last_ack_seq,updated_at) VALUES(?,?,?,?) ON CONFLICT(stream_id,peer_device_id) DO UPDATE SET last_ack_seq=excluded.last_ack_seq,updated_at=excluded.updated_at',
      stream, peer, acknowledgedSeq, new Date().toISOString(),
    );
  });
}

export async function getStreamJournalCursor(db: SQLite.SQLiteDatabase, streamId: string, peerDeviceId: string): Promise<number> {
  const row = await db.getFirstAsync<{ last_ack_seq: number }>(
    'SELECT last_ack_seq FROM stream_peer_cursors WHERE stream_id=? AND peer_device_id=?', streamId, peerDeviceId,
  );
  return row?.last_ack_seq ?? 0;
}
