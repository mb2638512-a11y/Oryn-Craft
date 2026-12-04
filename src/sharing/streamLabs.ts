import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';

export type StreamScopeKind = 'all' | 'category' | 'collection';
export interface StreamLab {
  id: string; name: string; description: string; createdAt: string; updatedAt: string;
  scopeKind: StreamScopeKind; scopeValue: string;
}
type StreamLabRow = {
  id:string;name:string;description:string;created_at:string;updated_at:string;
  scope_kind:StreamScopeKind;scope_value:string;
};
function mapRow(row:StreamLabRow):StreamLab {
  return {id:row.id,name:row.name,description:row.description,createdAt:row.created_at,updatedAt:row.updated_at,scopeKind:row.scope_kind||'category',scopeValue:row.scope_value||'AI'};
}
export async function ensureStreamLabsSchema(db:SQLite.SQLiteDatabase):Promise<void>{
 await db.execAsync(`
  CREATE TABLE IF NOT EXISTS stream_labs(
   id TEXT PRIMARY KEY NOT NULL,name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',
   created_at TEXT NOT NULL,updated_at TEXT NOT NULL,
   scope_kind TEXT NOT NULL DEFAULT 'category' CHECK(scope_kind IN ('all','category','collection')),
   scope_value TEXT NOT NULL DEFAULT 'AI'
  );
  CREATE INDEX IF NOT EXISTS idx_stream_labs_updated ON stream_labs(updated_at DESC);
 `);
 const cols=await db.getAllAsync<{name:string}>('PRAGMA table_info(stream_labs)');
 if(!cols.some(c=>c.name==='scope_kind')) await db.execAsync("ALTER TABLE stream_labs ADD COLUMN scope_kind TEXT NOT NULL DEFAULT 'category'");
 if(!cols.some(c=>c.name==='scope_value')) await db.execAsync("ALTER TABLE stream_labs ADD COLUMN scope_value TEXT NOT NULL DEFAULT 'AI'");
}
export async function listStreamLabs(db:SQLite.SQLiteDatabase):Promise<StreamLab[]>{
 await ensureStreamLabsSchema(db);
 return (await db.getAllAsync<StreamLabRow>('SELECT id,name,description,created_at,updated_at,scope_kind,scope_value FROM stream_labs ORDER BY updated_at DESC')).map(mapRow);
}
function validateScope(kind:StreamScopeKind,value:string):string{
 if(!['all','category','collection'].includes(kind))throw new Error('Unsupported Stream Lab scope.');
 const normalized=value.trim();
 if(kind!=='all'&&!normalized)throw new Error('Enter a category or collection name for this Stream Lab.');
 if(normalized.length>160)throw new Error('Stream Lab scope name is too long.');
 return kind==='all'?'':normalized;
}
export async function createStreamLab(db:SQLite.SQLiteDatabase,input:{name:string;description?:string;scopeKind?:StreamScopeKind;scopeValue?:string}):Promise<StreamLab>{
 const name=input.name.trim(),description=(input.description||'').trim(),scopeKind=input.scopeKind||'category',scopeValue=validateScope(scopeKind,input.scopeValue||'AI');
 if(!name||name.length>80)throw new Error('Stream Lab name must be between 1 and 80 characters.');
 if(description.length>500)throw new Error('Stream Lab description cannot exceed 500 characters.');
 await ensureStreamLabsSchema(db);const now=new Date().toISOString();
 const lab:StreamLab={id:Crypto.randomUUID(),name,description,createdAt:now,updatedAt:now,scopeKind,scopeValue};
 await db.runAsync('INSERT INTO stream_labs(id,name,description,created_at,updated_at,scope_kind,scope_value) VALUES(?,?,?,?,?,?,?)',lab.id,lab.name,lab.description,now,now,scopeKind,scopeValue);
 return lab;
}
export async function updateStreamLab(db:SQLite.SQLiteDatabase,id:string,input:{name:string;description?:string;scopeKind?:StreamScopeKind;scopeValue?:string}):Promise<void>{
 const name=input.name.trim(),description=(input.description||'').trim();
 if(!id.trim()||!name||name.length>80)throw new Error('A valid Stream Lab ID and name are required.');
 if(description.length>500)throw new Error('Stream Lab description cannot exceed 500 characters.');
 const current=await db.getFirstAsync<{scope_kind:StreamScopeKind;scope_value:string}>('SELECT scope_kind,scope_value FROM stream_labs WHERE id=?',id);
 if(!current)throw new Error('Stream Lab was not found.');
 const scopeKind=input.scopeKind||current.scope_kind,scopeValue=validateScope(scopeKind,input.scopeValue??current.scope_value);
 const scopeChanged=scopeKind!==current.scope_kind||scopeValue!==current.scope_value;
 if(scopeChanged){
  const active=await db.getFirstAsync<{count:number}>("SELECT COUNT(*) AS count FROM stream_lab_memberships WHERE lab_id=? AND status='active'",id);
  if((active?.count??0)>0)throw new Error('Revoke active subscribers before changing a Stream Lab scope. Create a new lab or invite them again after changing the scope.');
 }
 await db.withTransactionAsync(async()=>{
  if(scopeChanged){
   await db.runAsync('DELETE FROM stream_change_journal_v2 WHERE stream_id=?',id);
   await db.runAsync('DELETE FROM stream_peer_cursors WHERE stream_id=?',id);
   await db.runAsync('DELETE FROM stream_lab_seed_state WHERE stream_id=?',id);\n   await db.runAsync('DELETE FROM stream_lab_prompt_membership WHERE stream_id=?',id);
  }
  await db.runAsync('UPDATE stream_labs SET name=?,description=?,scope_kind=?,scope_value=?,updated_at=? WHERE id=?',name,description,scopeKind,scopeValue,new Date().toISOString(),id);
 });
}
export async function deleteStreamLab(db:SQLite.SQLiteDatabase,id:string):Promise<void>{
 await db.withTransactionAsync(async()=>{
  await db.runAsync('DELETE FROM stream_lab_memberships WHERE lab_id=?',id);
  await db.runAsync('DELETE FROM stream_change_journal_v2 WHERE stream_id=?',id);\n  await db.runAsync('DELETE FROM stream_peer_cursors WHERE stream_id=?',id);\n  await db.runAsync('DELETE FROM stream_lab_seed_state WHERE stream_id=?',id);\n  await db.runAsync('DELETE FROM stream_lab_prompt_membership WHERE stream_id=?',id);\n  await db.runAsync('DELETE FROM stream_labs WHERE id=?',id);
 });
}
