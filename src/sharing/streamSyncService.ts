import * as SQLite from 'expo-sqlite';
import { OrynSyncEngine, type SyncPeer, type SyncTransportAdapter } from './syncEngine';
import { acknowledgeStreamJournalCursor, getStreamJournalCursor, readStreamJournalBatch } from './streamJournal';
import { exchangeStreamEnvelope } from './streamWire';
import { libraryP2P } from './p2pClient';
import { isNearbyPeerConnected, sendNearbyMessage } from './nearbyTransport';

export async function syncLibraryWithTrustedPeer(
 db:SQLite.SQLiteDatabase,localDeviceId:string,remoteDeviceId:string,peerKey:string,streamId:string,
 send:(peerKey:string,messageId:string,payload:string)=>Promise<boolean>,
):Promise<{sentEvents:number;acknowledgedThroughSeq:number;queued:boolean}>{
 if(!streamId.trim())throw new Error('A Stream Lab ID is required for scoped sync.');
 const peer:SyncPeer={deviceId:remoteDeviceId,displayName:'Trusted device',paired:true};
 const adapter:SyncTransportAdapter={
  transport:'internet',
  async isPeerReachable(candidate){return candidate.deviceId===remoteDeviceId&&libraryP2P.isPeerConnected(peerKey);},
  async exchange(_peer,envelope){return exchangeStreamEnvelope(peerKey,envelope,send);},
 };
 const nearbyAdapter:SyncTransportAdapter={
  transport:'nearby-connections',
  async isPeerReachable(candidate){return candidate.deviceId===remoteDeviceId&&isNearbyPeerConnected(peerKey);},
  async exchange(_peer,envelope){return exchangeStreamEnvelope(peerKey,envelope,(key,id,payload)=>sendNearbyMessage(key,id,payload));},
 };
 const engine=new OrynSyncEngine({
  localDeviceId,streamId,batchSize:10,
  journal:{
   getCursor:(id,peerId)=>getStreamJournalCursor(db,id,peerId),
   readBatch:(after,limit)=>readStreamJournalBatch(db,streamId,after,limit),
   acknowledge:(id,peerId,seq)=>acknowledgeStreamJournalCursor(db,id,peerId,seq),
  },
  adapters:[adapter,nearbyAdapter],
  async authenticatePeer(candidate){
   if(!candidate.paired||candidate.deviceId!==remoteDeviceId)return false;
   const member=await db.getFirstAsync<{status:string;peer_public_key:string}>(
    'SELECT status,peer_public_key FROM stream_lab_memberships WHERE lab_id=? AND remote_device_id=? AND peer_public_key=? AND status=? AND role=\'owner\' LIMIT 1',
    streamId,remoteDeviceId,peerKey.toLowerCase(),'active');
   return !!member;
  },
 });
 const result=await engine.syncPeer(peer);
 return {sentEvents:result.sentEvents,acknowledgedThroughSeq:result.acknowledgedThroughSeq,queued:result.queued};
}
