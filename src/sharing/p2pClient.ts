import { Worklet } from 'react-native-bare-kit';
import * as SecureStore from 'expo-secure-store';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import {
  createTransferWorkerClient,
  type RendererTransferEvent,
  type RememberVoteInput,
  type RememberedPeer,
  type SetRelayConfigInput,
  type TransferRPC,
  type TransferWorkerProcess,
  type WorkerClient,
} from '@altersend/core';

import workletBundle from '../../bundles/app-android.bundle.js';

const DEVICE_SECRET_KEY = 'adnan.library.device.secret';

type Listener = (event: RendererTransferEvent) => void;

function nativePath(uri: string): string {
  return uri.replace(/^file:\/\//, '');
}

async function ensureDirectory(uri: string): Promise<void> {
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) await FileSystem.makeDirectoryAsync(uri, { intermediates: true });
}

class LibraryP2PClient {
  private worklet: Worklet | null = null;
  private client: WorkerClient | null = null;
  private startPromise: Promise<void> | null = null;
  private listeners = new Set<Listener>();
  private activePeerKeys = new Set<string>();

  readonly worker: TransferRPC = new Proxy({} as TransferRPC, {
    get: (_target, prop) => {
      if (typeof prop !== 'string') return undefined;
      return async (...args: unknown[]) => {
        const client = await this.getClient();
        const method = prop as keyof TransferRPC;
        const callable = client[method] as unknown as (...values: unknown[]) => Promise<unknown>;
        return callable(...args);
      };
    },
  });

  async start(): Promise<void> {
    if (Platform.OS !== 'android') {
      throw new Error('Library Connect P2P is currently enabled for Android builds only.');
    }
    if (this.startPromise) return this.startPromise;

    this.startPromise = (async () => {
      const cacheRoot = FileSystem.cacheDirectory;
      const documentRoot = FileSystem.documentDirectory;
      if (!cacheRoot || !documentRoot) {
        throw new Error('App storage is unavailable; cannot start the P2P engine.');
      }

      const storageUri = cacheRoot + 'adnan-library-p2p/';
      const identityUri = documentRoot + 'adnan-library-identity/';
      await ensureDirectory(storageUri);
      await ensureDirectory(identityUri);

      const args = [
        `--storage=${nativePath(storageUri)}`,
        `--identity=${nativePath(identityUri)}`,
        '--device-name=ORYN Craft',
        '--device-type=phone',
      ];

      const worklet = new Worklet();
      this.worklet = worklet;
      worklet.start('/adnan-library-p2p.bundle', workletBundle, args);

      const client = createTransferWorkerClient(
        worklet.IPC as unknown as TransferWorkerProcess,
        {
          onEvent: event => {
            if (event.type === 'status' && event.peer) {
              if (event.state === 'peer-connected' || event.state === 'peer-authenticated') this.activePeerKeys.add(event.peer.toLowerCase());
              if (event.state === 'peer-disconnected' || event.state === 'peer-session-ended' || event.state === 'peer-unauthenticated') this.activePeerKeys.delete(event.peer.toLowerCase());
            }
            for (const listener of this.listeners) {
              try { listener(event); } catch (error) {
                console.warn('Library Connect listener failed', error);
              }
            }
          },
        },
      );
      this.client = client;
      await client.ready;

      let secret: string | null = null;
      try { secret = await SecureStore.getItemAsync(DEVICE_SECRET_KEY); } catch {}
      const initialized = await client.initDeviceSecret({ mode: 'managed', secret });
      if (initialized.secretKey) {
        await SecureStore.setItemAsync(DEVICE_SECRET_KEY, initialized.secretKey);
      }
      await client.setRelayConfig({ enabled: false }).catch(error => {
        console.warn('Optional relay config was not applied', error);
      });
    })().catch(error => {
      this.client?.destroy(error instanceof Error ? error : new Error(String(error)));
      this.client = null;
      this.activePeerKeys.clear();
      this.worklet?.terminate();
      this.worklet = null;
      this.startPromise = null;
      throw error;
    });

    return this.startPromise;
  }

  onEvent(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async createShareCode(): Promise<string> {
    const client = await this.getClient();
    const result = await client.host();
    return result.topic;
  }

  async connectWithCode(code: string): Promise<void> {
    const topic = code.trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(topic)) {
      throw new Error('Join code must contain exactly 64 hexadecimal characters.');
    }
    const client = await this.getClient();
    await client.join(topic);
  }

  isPeerConnected(peerKey: string): boolean { return this.activePeerKeys.has(peerKey.toLowerCase()); }

  async waitForPeerConnected(peerKey: string, timeoutMs = 12_000): Promise<void> {
    const key = peerKey.toLowerCase();
    if (this.activePeerKeys.has(key)) return;
    await new Promise<void>((resolve, reject) => {
      let unsubscribe = () => {};
      const timer = setTimeout(() => { unsubscribe(); reject(new Error('Timed out waiting for this trusted phone to reconnect.')); }, timeoutMs);
      unsubscribe = this.onEvent(event => {
        if (event.type === 'status' && event.state === 'peer-connected' && event.peer?.toLowerCase() === key) {
          clearTimeout(timer); unsubscribe(); resolve();
        }
      });
    });
  }

  async sendStreamMessage(peerKey: string, messageId: string, payload: string): Promise<boolean> {
    if (!/^[0-9a-f]{64}$/i.test(peerKey)) throw new Error('Invalid paired peer identity.');
    if (!messageId || messageId.length > 128) throw new Error('Invalid stream message ID.');
    if (!payload || payload.length > 60_000) throw new Error('Stream message payload exceeds 60 KB.');
    const result = await (await this.getClient()).sendStreamMessage(peerKey, messageId, payload);
    return result.delivered;
  }

  async shareFiles(files: Array<{ path: string; name: string }>): Promise<number> {
    if (!Array.isArray(files) || files.length === 0) {
      throw new Error('Choose at least one file to send.');
    }
    const prepared: Array<{ path: string; name: string; kind: 'file' }> = [];
    const names = new Set<string>();
    for (const file of files) {
      if (!file || typeof file.path !== 'string' || !file.path.trim() ||
          typeof file.name !== 'string' || !file.name.trim()) {
        throw new Error('A selected file is missing its path or filename.');
      }
      const cleanName = file.name.split(/[\\/]/).pop()!
        .replace(/[<>:"/\\|?*\\u0000-\\u001F]/g, '_')
        .replace(/^\\.+/, '').trim().slice(0, 180);
      if (!cleanName) throw new Error('A selected file has an invalid filename.');
      const key = cleanName.toLocaleLowerCase();
      if (names.has(key)) throw new Error('Two selected files have the same filename: ' + cleanName);
      names.add(key);
      const info = await FileSystem.getInfoAsync(file.path);
      if (!info.exists || info.isDirectory) {
        throw new Error('The selected file is no longer available: ' + cleanName);
      }
      prepared.push({ path: nativePath(file.path), name: cleanName, kind: 'file' });
    }
    const client = await this.getClient();
    const result = await client.shareFiles(prepared);
    return result.acceptedFiles;
  }

  private workspaceRoot(): string {
    const root = FileSystem.documentDirectory;
    if (!root) throw new Error('App document storage is unavailable.');
    return root + 'ORYN Craft Workspace/';
  }

  async ensureWorkspace(): Promise<void> {
    const root = this.workspaceRoot();
    const documentRoot = FileSystem.documentDirectory;
    if (documentRoot) {
      const legacyRoots = [documentRoot + 'ORYN Workspace/', documentRoot + 'Adnan Workspace/'];
      const currentInfo = await FileSystem.getInfoAsync(root);
      if (!currentInfo.exists) {
        for (const legacyRoot of legacyRoots) {
          const legacyInfo = await FileSystem.getInfoAsync(legacyRoot);
          if (legacyInfo.exists) {
            await FileSystem.moveAsync({ from: legacyRoot, to: root });
            break;
          }
        }
      }
    }
    const folders = ['Inbox', 'Documents', 'Images', 'Videos', 'Audio', 'Archives', 'Code', 'Projects', 'Backups', 'Exports', 'Other', 'Library Transfers'];
    await ensureDirectory(root);
    for (const folder of folders) await ensureDirectory(root + folder + '/');
  }

  private workspaceFolderFor(name: string): string {
    const extension = name.includes('.') ? name.split('.').pop()?.toLowerCase() || '' : '';
    if (['jpg','jpeg','png','gif','webp','heic','heif','bmp','svg','tif','tiff','avif'].includes(extension)) return 'Images';
    if (['mp4','m4v','mov','mkv','webm','avi','3gp','mpeg','mpg'].includes(extension)) return 'Videos';
    if (['mp3','wav','m4a','aac','ogg','flac','opus','wma'].includes(extension)) return 'Audio';
    if (['pdf','doc','docx','odt','rtf','txt','md','csv','xls','xlsx','ppt','pptx','epub'].includes(extension)) return 'Documents';
    if (['zip','rar','7z','tar','gz','bz2','xz'].includes(extension)) return 'Archives';
    if (['js','jsx','ts','tsx','py','java','kt','kts','html','htm','css','scss','json','xml','yaml','yml','toml','sql','go','rs','c','cpp','h','hpp','sh','bat','ps1','ipynb'].includes(extension)) return 'Code';
    return 'Other';
  }

  async listWorkspaceFiles(): Promise<Array<{ name: string; uri: string; size: number; folder: string }>> {
    await this.ensureWorkspace();
    const root = this.workspaceRoot();
    const folders = ['Inbox', 'Documents', 'Images', 'Videos', 'Audio', 'Archives', 'Code', 'Projects', 'Backups', 'Exports', 'Other', 'Library Transfers'];
    const entries: Array<{ name: string; uri: string; size: number; folder: string }> = [];
    for (const folder of folders) {
      const dir = root + folder + '/';
      const names = await FileSystem.readDirectoryAsync(dir).catch(() => []);
      for (const name of names) {
        const uri = dir + name;
        const info = await FileSystem.getInfoAsync(uri);
        if (info.exists && !info.isDirectory) entries.push({ name, uri, size: info.size || 0, folder });
      }
    }
    return entries.sort((a, b) => b.name.localeCompare(a.name));
  }

  async downloadFiles(
    transferId: string,
    files: Array<{ fileId: string; name: string; size: number }>,
    destination: 'library' | 'workspace' = 'library',
  ): Promise<Array<{ fileName: string; ok: boolean; savedTo?: string; message?: string }>> {
    const client = await this.getClient();
    await this.ensureWorkspace();
    const root = this.workspaceRoot();
    const offeredNames = new Set<string>();
    let offeredBytes = 0;
    const downloadItems = [];
    for (const file of files) {
      if (!file.fileId || !file.name || !Number.isSafeInteger(file.size) || file.size < 0) throw new Error('The peer offered invalid file metadata.');
      offeredBytes += file.size;
      if (!Number.isSafeInteger(offeredBytes)) throw new Error('The total transfer size exceeds this device/runtime safe integer range.');
      const originalName = file.name.split(/[\\\\/]/).pop() || 'received-file';
      const cleaned = originalName.replace(/[<>:\"/\\\\|?*\\u0000-\\u001F]/g, '_').replace(/^\\.+/, '').trim().slice(0, 180) || 'received-file';
      const folder = destination === 'library' ? 'Library Transfers' : this.workspaceFolderFor(cleaned);
      const directory = root + folder + '/';
      await ensureDirectory(directory);
      const dot = cleaned.lastIndexOf('.');
      const base = dot > 0 ? cleaned.slice(0, dot) : cleaned;
      const extension = dot > 0 ? cleaned.slice(dot) : '';
      let safeName = cleaned;
      let suffix = 2;
      while (offeredNames.has(folder + '/' + safeName) || (await FileSystem.getInfoAsync(directory + safeName)).exists) {
        safeName = (base.slice(0, Math.max(1, 170 - String(suffix).length)) + ' (' + suffix++ + ')' + extension).slice(0, 180);
      }
      offeredNames.add(folder + '/' + safeName);
      downloadItems.push({ transferId, fileId: file.fileId, name: safeName, size: file.size, path: nativePath(directory + safeName), targetDir: nativePath(directory), overwrite: false });
    }
    const result = await client.downloadFiles(downloadItems);
    return result.files;
  }

  async hostPairing(): Promise<string> {
    const client = await this.getClient();
    const result = await client.hostPairing();
    return result.topic;
  }

  async joinPairing(code: string): Promise<void> {
    const topic = code.trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(topic)) throw new Error('Invalid pairing code.');
    const client = await this.getClient();
    await client.joinPairing(topic);
  }

  async rememberedDevices(): Promise<RememberedPeer[]> {
    return (await this.getClient()).peersList();
  }

  async rememberVote(input: RememberVoteInput): Promise<void> {
    await (await this.getClient()).rememberVote(input);
  }

  async renameDevice(remoteDevicePubkey: string, displayName: string): Promise<RememberedPeer | null> {
    return (await this.getClient()).renamePeer({ remoteDevicePubkey, displayName });
  }

  async pauseDownload(fileId: string): Promise<void> {
    await (await this.getClient()).pauseDownload(fileId);
  }

  async getRelayConfig(): Promise<SetRelayConfigInput> {
    try {
      const stored = await SecureStore.getItemAsync('adnan.library.relay.config');
      return stored ? JSON.parse(stored) as SetRelayConfigInput : { enabled: false };
    } catch {
      return { enabled: false };
    }
  }

  async setRelayConfig(config: SetRelayConfigInput): Promise<void> {
    await (await this.getClient()).setRelayConfig(config);
    await SecureStore.setItemAsync('adnan.library.relay.config', JSON.stringify(config));
  }

  async testCustomRelay() {
    return (await this.getClient()).testCustomRelay();
  }

  async checkNetwork() {
    return (await this.getClient()).checkNetwork();
  }

  async forgetDevice(publicKey: string): Promise<void> {
    await (await this.getClient()).forgetPeer(publicKey);
  }

  async disconnect(): Promise<void> {
    if (!this.client) return;
    try { await this.client.disconnect(); } finally {
      this.client.destroy();
      this.client = null;
      this.activePeerKeys.clear();
      this.worklet?.terminate();
      this.worklet = null;
      this.startPromise = null;
    }
  }

  private async getClient(): Promise<WorkerClient> {
    await this.start();
    if (!this.client) throw new Error('P2P worker did not initialize.');
    return this.client;
  }
}

export const libraryP2P = new LibraryP2PClient();
export type { RendererTransferEvent };
