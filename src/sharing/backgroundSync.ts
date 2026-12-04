import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { libraryP2P } from './p2pClient';
import { listStreamLabMemberships } from './streamMemberships';
import { syncLibraryWithTrustedPeer } from './streamSyncService';

export const ORYN_STREAM_BACKGROUND_TASK = 'oryn-stream-lab-background-sync';

if (!TaskManager.isTaskDefined(ORYN_STREAM_BACKGROUND_TASK)) {
  TaskManager.defineTask(ORYN_STREAM_BACKGROUND_TASK, async () => {
    let started = false;
    try {
      const db = await SQLite.openDatabaseAsync('adnan-prompts.db');
      const memberships = (await listStreamLabMemberships(db)).filter(item => item.status === 'active' && item.topic && item.remoteDeviceId && item.peerPublicKey);
      if (!memberships.length) return BackgroundTask.BackgroundTaskResult.Success;
      let localDeviceId = await SecureStore.getItemAsync('adnan.library.device.id');
      if (!localDeviceId) return BackgroundTask.BackgroundTaskResult.Success;
      await libraryP2P.start();
      started = true;
      for (const member of memberships) {
        try {
          await libraryP2P.connectWithCode(member.topic);
          await new Promise<void>(resolve => {
            let done = false;
            let unsubscribe = () => {};
            let timer: ReturnType<typeof setTimeout>;
            const finish = () => { if (done) return; done = true; unsubscribe(); clearTimeout(timer); resolve(); };
            unsubscribe = libraryP2P.onEvent(event => {
              if (event.type === 'status' && event.state === 'peer-connected' && event.peer?.toLowerCase() === member.peerPublicKey.toLowerCase()) finish();
            });
            timer = setTimeout(finish, 12_000);
          });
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
