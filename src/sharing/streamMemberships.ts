import * as SQLite from 'expo-sqlite';

export type StreamLabMembership = {
  labId: string;
  labName: string;
  labDescription: string;
  ownerDeviceId: string;
  remoteDeviceId: string;
  peerPublicKey: string;
  topic: string;
  role: 'owner' | 'subscriber';
  status: 'pending' | 'active' | 'declined' | 'revoked';
  updatedAt: string;
};

type Row = {
  lab_id: string; lab_name: string; lab_description: string; owner_device_id: string;
  remote_device_id: string; peer_public_key: string; topic: string; role: 'owner'|'subscriber';
  status: 'pending'|'active'|'declined'|'revoked'; updated_at: string;
};
const map = (r: Row): StreamLabMembership => ({
  labId:r.lab_id,labName:r.lab_name,labDescription:r.lab_description,ownerDeviceId:r.owner_device_id,
  remoteDeviceId:r.remote_device_id,peerPublicKey:r.peer_public_key,topic:r.topic||'',role:r.role,status:r.status,updatedAt:r.updated_at,
});

export async function ensureStreamMembershipSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS stream_lab_memberships (
      lab_id TEXT NOT NULL, lab_name TEXT NOT NULL, lab_description TEXT NOT NULL DEFAULT '',
      owner_device_id TEXT NOT NULL, remote_device_id TEXT NOT NULL, peer_public_key TEXT NOT NULL,
      topic TEXT NOT NULL DEFAULT '', role TEXT NOT NULL CHECK(role IN ('owner','subscriber')),
      status TEXT NOT NULL CHECK(status IN ('pending','active','declined','revoked')), updated_at TEXT NOT NULL,
      PRIMARY KEY(lab_id,remote_device_id,role)
    );
    CREATE INDEX IF NOT EXISTS idx_stream_members_peer ON stream_lab_memberships(peer_public_key,status);
  `);
  const columns=await db.getAllAsync<{name:string}>('PRAGMA table_info(stream_lab_memberships)');
  if(!columns.some(column=>column.name==='topic')) await db.execAsync("ALTER TABLE stream_lab_memberships ADD COLUMN topic TEXT NOT NULL DEFAULT ''");
}

export async function saveOutgoingStreamInvite(db: SQLite.SQLiteDatabase, lab: {id:string;name:string;description:string;scopeKind?:'all'|'category'|'collection';scopeValue?:string}, ownerDeviceId: string, remoteDeviceId: string, peerKey: string, topic: string): Promise<void> {
  await ensureStreamMembershipSchema(db);
  await db.runAsync(
    'INSERT INTO stream_lab_memberships(lab_id,lab_name,lab_description,owner_device_id,remote_device_id,peer_public_key,topic,role,status,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(lab_id,remote_device_id,role) DO UPDATE SET lab_name=excluded.lab_name,lab_description=excluded.lab_description,peer_public_key=excluded.peer_public_key,topic=excluded.topic,status=excluded.status,updated_at=excluded.updated_at',
    lab.id,lab.name,lab.description,ownerDeviceId,remoteDeviceId,peerKey.toLowerCase(),topic,'owner','pending',new Date().toISOString(),
  );
}

export async function acceptIncomingStreamInvite(db: SQLite.SQLiteDatabase, lab: {id:string;name:string;description:string;scopeKind?:'all'|'category'|'collection';scopeValue?:string}, ownerDeviceId: string, localDeviceId: string, peerKey: string, topic: string): Promise<void> {
  await ensureStreamMembershipSchema(db);
  await db.runAsync(
    'INSERT INTO stream_lab_memberships(lab_id,lab_name,lab_description,owner_device_id,remote_device_id,peer_public_key,topic,role,status,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(lab_id,remote_device_id,role) DO UPDATE SET lab_name=excluded.lab_name,lab_description=excluded.lab_description,peer_public_key=excluded.peer_public_key,topic=excluded.topic,status=excluded.status,updated_at=excluded.updated_at',
    lab.id,lab.name,lab.description,ownerDeviceId,ownerDeviceId,peerKey.toLowerCase(),topic,'subscriber','active',new Date().toISOString(),
  );
  await db.runAsync('INSERT INTO stream_labs(id,name,description,created_at,updated_at,scope_kind,scope_value) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,description=excluded.description,scope_kind=excluded.scope_kind,scope_value=excluded.scope_value,updated_at=excluded.updated_at',lab.id,lab.name,lab.description,new Date().toISOString(),new Date().toISOString(),lab.scopeKind||'category',lab.scopeValue||'AI');
}

export async function updateStreamInviteResponse(db: SQLite.SQLiteDatabase, labId: string, remoteDeviceId: string, peerKey: string, accepted: boolean): Promise<void> {
  await ensureStreamMembershipSchema(db);
  await db.runAsync(
    "UPDATE stream_lab_memberships SET status=?,updated_at=? WHERE lab_id=? AND remote_device_id=? AND peer_public_key=? AND role='owner'",
    accepted?'active':'declined',new Date().toISOString(),labId,remoteDeviceId,peerKey.toLowerCase(),
  );
}

export async function listStreamLabMemberships(db: SQLite.SQLiteDatabase): Promise<StreamLabMembership[]> {
  await ensureStreamMembershipSchema(db);
  const rows=await db.getAllAsync<Row>('SELECT * FROM stream_lab_memberships ORDER BY updated_at DESC');
  return rows.map(map);
}

export async function revokeStreamLabMembership(db: SQLite.SQLiteDatabase, labId: string, remoteDeviceId: string, peerKey: string): Promise<void> {
  await ensureStreamMembershipSchema(db);
  await db.runAsync(
    "UPDATE stream_lab_memberships SET status='revoked',updated_at=? WHERE lab_id=? AND remote_device_id=? AND peer_public_key=?",
    new Date().toISOString(),labId,remoteDeviceId,peerKey.toLowerCase(),
  );
}
