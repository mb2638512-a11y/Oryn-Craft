import * as SQLite from 'expo-sqlite';
import type { StreamJournalEvent } from './streamJournal';
import type { SyncEnvelope, SyncReceipt } from './syncEngine';

type PromptPayload = {
  title: string;
  body: string;
  category: string;
  tags: string;
  collection: string;
  favorite: boolean;
  updatedAt: string;
};

type StoredCursor = { last_committed_seq: number };
type ExistingPrompt = { id: number; sync_updated_at: string | null };
type ExistingTombstone = { deleted_at: string };

const MAX_TEXT = 200_000;

function parsePromptPayload(value: Record<string, unknown>): PromptPayload {
  const title = value.title;
  const body = value.body;
  const category = value.category;
  const tags = value.tags;
  const collection = value.collection;
  const favorite = value.favorite;
  const updatedAt = value.updatedAt;
  if (typeof title !== 'string' || !title.trim() || title.length > 500) throw new Error('Incoming prompt title is invalid.');
  if (typeof body !== 'string' || body.length > MAX_TEXT) throw new Error('Incoming prompt body is invalid.');
  if (typeof category !== 'string' || !category.trim() || category.length > 120) throw new Error('Incoming prompt category is invalid.');
  if (typeof tags !== 'string' || tags.length > 4_000) throw new Error('Incoming prompt tags are invalid.');
  if (typeof collection !== 'string' || collection.length > 180) throw new Error('Incoming prompt collection is invalid.');
  if (typeof favorite !== 'boolean') throw new Error('Incoming prompt favourite flag is invalid.');
  if (typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt))) throw new Error('Incoming prompt timestamp is invalid.');
  return { title, body, category, tags, collection, favorite, updatedAt };
}

function parsePositiveId(value: string): number {
  if (!/^\d+$/.test(value)) throw new Error('Incoming prompt identity is invalid.');
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) throw new Error('Incoming prompt identity is invalid.');
  return parsed;
}

/**
 * Receiver-side durable event applier.
 *
 * The caller must authenticate and encrypt the transport session before calling
 * this function. ACKs are returned only after the event rows, prompt mutations,
 * tombstones and cursor have committed in one SQLite transaction.
 */
export async function ensureStreamReceiverSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS stream_received_events (
      event_id TEXT PRIMARY KEY,
      stream_id TEXT NOT NULL,
      sender_device_id TEXT NOT NULL,
      sender_seq INTEGER NOT NULL,
      received_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_stream_received_sender_seq
      ON stream_received_events(stream_id, sender_device_id, sender_seq);
    CREATE TABLE IF NOT EXISTS stream_received_cursors (
      stream_id TEXT NOT NULL,
      sender_device_id TEXT NOT NULL,
      last_committed_seq INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(stream_id, sender_device_id)
    );
  `);
}

export async function applyIncomingStreamBatch(
  db: SQLite.SQLiteDatabase,
  envelope: SyncEnvelope,
  localDeviceId: string,
): Promise<SyncReceipt> {
  if (envelope.protocol !== 'oryn-sync' || envelope.protocolVersion !== 1) throw new Error('Unsupported sync protocol.');
  if (!envelope.streamId.trim() || !envelope.senderDeviceId.trim() || !envelope.receiverDeviceId.trim() || !localDeviceId.trim()) throw new Error('Sync envelope identity is incomplete.');
  if (envelope.receiverDeviceId !== localDeviceId || envelope.senderDeviceId === localDeviceId) throw new Error('Sync envelope is addressed to a different device.');
  if (!Array.isArray(envelope.events) || envelope.events.length > 500) throw new Error('Incoming sync batch is too large.');
  if (!Number.isSafeInteger(envelope.afterSeq) || envelope.afterSeq < 0) throw new Error('Incoming sync cursor is invalid.');

  await ensureStreamReceiverSchema(db);
  const acceptedEventIds: string[] = [];
  let committedThroughSeq = envelope.afterSeq;

  await db.withTransactionAsync(async () => {
    const saved = await db.getFirstAsync<StoredCursor>(
      'SELECT last_committed_seq FROM stream_received_cursors WHERE stream_id=? AND sender_device_id=?',
      envelope.streamId, envelope.senderDeviceId,
    );
    const storedCursor = saved?.last_committed_seq ?? 0;
    if (envelope.afterSeq > storedCursor) throw new Error('Sender skipped events; receiver cursor is behind the requested batch.');
    let cursor = storedCursor;
    committedThroughSeq = storedCursor;

    for (const event of envelope.events) {
      if (!Number.isSafeInteger(event.seq) || event.seq <= 0) throw new Error('Incoming event sequence is invalid.');
      if (event.seq <= storedCursor) continue;
      if (event.seq !== cursor + 1) throw new Error('Incoming event sequence contains a gap; refusing a non-contiguous ACK.');
      if (event.schemaVersion !== 1 || typeof event.eventId !== 'string' || event.eventId.length > 128 || !event.eventId || event.originDeviceId !== envelope.senderDeviceId || typeof event.entityId !== 'string' || !event.entityId || event.entityId.length > 180 || !event.payload || typeof event.payload !== 'object' || Array.isArray(event.payload)) {
        throw new Error('Incoming event identity or schema is invalid.');
      }
      if (event.operation !== 'upsert' && event.operation !== 'delete') throw new Error('Incoming event operation is invalid.');
      const labScope = await db.getFirstAsync<{scope_kind:string;scope_value:string}>('SELECT scope_kind,scope_value FROM stream_labs WHERE id=?',envelope.streamId);
      if (!labScope) throw new Error('This Stream Lab does not exist on the receiving device.');
      const eventCategory = event.operation === 'upsert' ? event.payload.category : event.payload.category;
      const eventCollection = event.operation === 'upsert' ? event.payload.collection : event.payload.collection;
      if (labScope.scope_kind === 'category' && (typeof eventCategory !== 'string' || eventCategory !== labScope.scope_value)) throw new Error('Incoming event is outside this Stream Lab category scope.');
      if (labScope.scope_kind === 'collection' && (typeof eventCollection !== 'string' || eventCollection !== labScope.scope_value)) throw new Error('Incoming event is outside this Stream Lab collection scope.');
      if (!['all','category','collection'].includes(labScope.scope_kind)) throw new Error('This Stream Lab has an unsupported scope policy.');

      if (!Number.isFinite(Date.parse(event.occurredAt))) throw new Error('Incoming event timestamp is invalid.');

      const duplicate = await db.getFirstAsync<{ event_id: string }>(
        'SELECT event_id FROM stream_received_events WHERE event_id=?', event.eventId,
      );
      if (!duplicate) {
        if (event.operation === 'upsert') {
          const prompt = parsePromptPayload(event.payload);
          const originPromptId = parsePositiveId(event.entityId);
          const tombstone = await db.getFirstAsync<ExistingTombstone>(
            'SELECT deleted_at FROM prompt_tombstones WHERE origin_device=? AND origin_prompt_id=?',
            envelope.senderDeviceId, originPromptId,
          );
          const deletedAt = tombstone ? Date.parse(tombstone.deleted_at) || 0 : 0;
          const incomingAt = Date.parse(prompt.updatedAt);
          if (deletedAt >= incomingAt) {
            // A newer/equal deletion wins; retain the tombstone to prevent resurrection.
          } else {
            const existing = await db.getFirstAsync<ExistingPrompt>(
              'SELECT id,sync_updated_at FROM prompts WHERE sync_origin_device=? AND sync_origin_prompt_id=?',
              envelope.senderDeviceId, originPromptId,
            );
            const localAt = existing ? Date.parse(existing.sync_updated_at || '') || 0 : 0;
            if (!existing) {
              await db.runAsync(
                'INSERT INTO prompts(title,body,category,tags,attachments,collection,favorite,sync_origin_device,sync_origin_prompt_id,sync_updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
                prompt.title, prompt.body, prompt.category, prompt.tags, '[]', prompt.collection, prompt.favorite ? 1 : 0,
                envelope.senderDeviceId, originPromptId, prompt.updatedAt,
              );
            } else if (incomingAt > localAt) {
              await db.runAsync(
                'UPDATE prompts SET title=?,body=?,category=?,tags=?,collection=?,favorite=?,sync_updated_at=? WHERE id=?',
                prompt.title, prompt.body, prompt.category, prompt.tags, prompt.collection, prompt.favorite ? 1 : 0,
                prompt.updatedAt, existing.id,
              );
            }
            if (prompt.category) await db.runAsync('INSERT OR IGNORE INTO custom_categories(name) VALUES(?)', prompt.category);
            if (prompt.collection) await db.runAsync('INSERT OR IGNORE INTO collections(name) VALUES(?)', prompt.collection);
            if (tombstone && incomingAt > deletedAt) {
              await db.runAsync('DELETE FROM prompt_tombstones WHERE origin_device=? AND origin_prompt_id=?', envelope.senderDeviceId, originPromptId);
            }
          }
        } else {
          const originDevice = event.payload.originDeviceId;
          const originPromptId = event.payload.originPromptId;
          const deletedAtValue = event.payload.deletedAt;
          if (typeof originDevice !== 'string' || !originDevice.trim() ||
              typeof originPromptId !== 'number' || !Number.isSafeInteger(originPromptId) || originPromptId < 1 ||
              typeof deletedAtValue !== 'string' || !Number.isFinite(Date.parse(deletedAtValue))) {
            throw new Error('Incoming deletion tombstone is invalid.');
          }
          if (event.entityId !== originDevice + ':' + originPromptId) throw new Error('Incoming deletion identity does not match its tombstone.');
          const deletedAt = Date.parse(deletedAtValue);
          const existing = await db.getFirstAsync<ExistingPrompt>(
            'SELECT id,sync_updated_at FROM prompts WHERE sync_origin_device=? AND sync_origin_prompt_id=?',
            originDevice, originPromptId,
          );
          const localAt = existing ? Date.parse(existing.sync_updated_at || '') || 0 : 0;
          const priorTombstone = await db.getFirstAsync<ExistingTombstone>(
            'SELECT deleted_at FROM prompt_tombstones WHERE origin_device=? AND origin_prompt_id=?',
            originDevice, originPromptId,
          );
          const priorDeletedAt = priorTombstone ? Date.parse(priorTombstone.deleted_at) || 0 : 0;
          if (deletedAt > priorDeletedAt) {
            await db.runAsync(
              'INSERT OR REPLACE INTO prompt_tombstones(origin_device,origin_prompt_id,deleted_at) VALUES(?,?,?)',
              originDevice, originPromptId, deletedAtValue,
            );
          }
          if (existing && deletedAt > localAt) {
            await db.runAsync('DELETE FROM prompt_versions WHERE prompt_id=?', existing.id);
            await db.runAsync('DELETE FROM prompts WHERE id=?', existing.id);
          }
        }
        await db.runAsync(
          'INSERT INTO stream_received_events(event_id,stream_id,sender_device_id,sender_seq,received_at) VALUES(?,?,?,?,?)',
          event.eventId, envelope.streamId, envelope.senderDeviceId, event.seq, new Date().toISOString(),
        );
      }
      cursor = event.seq;
      committedThroughSeq = cursor;
      acceptedEventIds.push(event.eventId);
    }

    if (committedThroughSeq > storedCursor) {
      await db.runAsync(
        'INSERT INTO stream_received_cursors(stream_id,sender_device_id,last_committed_seq,updated_at) VALUES(?,?,?,?) ON CONFLICT(stream_id,sender_device_id) DO UPDATE SET last_committed_seq=excluded.last_committed_seq,updated_at=excluded.updated_at',
        envelope.streamId, envelope.senderDeviceId, committedThroughSeq, new Date().toISOString(),
      );
    }
  });

  return { committedThroughSeq, acceptedEventIds };
}
