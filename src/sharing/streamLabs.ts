import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';

export interface StreamLab {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

type StreamLabRow = {
  id: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
};

function mapRow(row: StreamLabRow): StreamLab {
  return { id: row.id, name: row.name, description: row.description, createdAt: row.created_at, updatedAt: row.updated_at };
}

export async function ensureStreamLabsSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS stream_labs (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_stream_labs_updated ON stream_labs(updated_at DESC);
  `);
}

export async function listStreamLabs(db: SQLite.SQLiteDatabase): Promise<StreamLab[]> {
  await ensureStreamLabsSchema(db);
  const rows = await db.getAllAsync<StreamLabRow>('SELECT id,name,description,created_at,updated_at FROM stream_labs ORDER BY updated_at DESC');
  return rows.map(mapRow);
}

export async function createStreamLab(
  db: SQLite.SQLiteDatabase,
  input: { name: string; description?: string },
): Promise<StreamLab> {
  const name = input.name.trim();
  const description = (input.description || '').trim();
  if (!name || name.length > 80) throw new Error('Stream Lab name must be between 1 and 80 characters.');
  if (description.length > 500) throw new Error('Stream Lab description cannot exceed 500 characters.');
  await ensureStreamLabsSchema(db);
  const now = new Date().toISOString();
  const lab: StreamLab = { id: Crypto.randomUUID(), name, description, createdAt: now, updatedAt: now };
  await db.runAsync(
    'INSERT INTO stream_labs(id,name,description,created_at,updated_at) VALUES(?,?,?,?,?)',
    lab.id, lab.name, lab.description, lab.createdAt, lab.updatedAt,
  );
  return lab;
}

export async function updateStreamLab(
  db: SQLite.SQLiteDatabase,
  id: string,
  input: { name: string; description?: string },
): Promise<void> {
  const name = input.name.trim();
  const description = (input.description || '').trim();
  if (!id.trim() || !name || name.length > 80) throw new Error('A valid Stream Lab ID and name are required.');
  if (description.length > 500) throw new Error('Stream Lab description cannot exceed 500 characters.');
  await db.runAsync('UPDATE stream_labs SET name=?,description=?,updated_at=? WHERE id=?', name, description, new Date().toISOString(), id);
}

export async function deleteStreamLab(db: SQLite.SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM stream_labs WHERE id=?', id);
}
