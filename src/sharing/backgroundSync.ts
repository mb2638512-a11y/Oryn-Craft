import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { libraryP2P } from './p2pClient';
import { listStreamLabMemberships } from './streamMemberships';
import { syncLibraryWithTrustedPeer } from './streamSyncService';
import { isNearbyPeerConnected } from './nearbyTransport';

export const ORYN_STREAM_BACKGROUND_TASK = 'oryn-stream-lab-background-sync';

if (!TaskManager.isTaskDefined(ORYN_STREAM_BACKGROUND_TASK)) {
  TaskManager.defineTask(ORYN_STREAM_BACKGROUND_TASK, async () => {
    let started = false;
    try {
      const db = await SQLite.openDatabaseAsync('adnan-prompts.db');
      const memberships = (await listStreamLabMemberships(db)).filter(item => item.status === 'active' && item.role === 'owner' && item.topic && item.remoteDeviceId && item.peerPublicKey);
      if (!memberships.length) return BackgroundTask.BackgroundTaskResult.Success;
      let localDeviceId = await SecureStore.getItemAsync('adnan.library.device.id');
      if (!localDeviceId) return BackgroundTask.BackgroundTaskResult.Success;
      await libraryP2P.start();
      started = true;
      for (const member of memberships) {
        try {
          if (!libraryP2P.isPeerConnected(member.peerPublicKey) && !isNearbyPeerConnected(member.peerPublicKey)) {
            await libraryP2P.connectWithCode(member.topic);
            await libraryP2P.waitForPeerConnected(member.peerPublicKey, 12_000);
          }
          if (!libraryP2P.isPeerConnected(member.peerPublicKey) && !isNearbyPeerConnected(member.peerPublicKey)) continue;
          await syncLibraryWithTrustedPeer(db, localDeviceId, member.remoteDeviceId, member.peerPublicKey, member.labId, member.labId,
            (target,id,payload) => libraryP2P.sendStreamMessage(target,id,payload));
        } catch {
          // Leave the durable per-peer cursor untouched; a later WorkManager run retries it.
        }
      }
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    } finally {
      if (started) await libraryP2P.disconnect().catch(() => {});
    }
  });
}

export async function ensureStreamBackgroundSync(): Promise<void> {
  try {
    if (!(await TaskManager.isAvailableAsync())) return;
    const registered = await TaskManager.isTaskRegisteredAsync(ORYN_STREAM_BACKGROUND_TASK);
    if (!registered) await BackgroundTask.registerTaskAsync(ORYN_STREAM_BACKGROUND_TASK, { minimumInterval: 15 });
  } catch (error) {
    console.warn('ORYN background sync could not be scheduled', error);
  }
}
