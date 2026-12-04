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

declare const require: (path: string) => number;

const DEVICE_SECRET_KEY = 'adnan.library.device.secret';
const WORKLET_BUNDLE = require('../../bundles/app-android.bundle.js');

type Listener = (event: RendererTransferEvent) => void;

function nativePath(uri: string): string {
  return uri.replace(/^file:\/\//, '');
}

async function ensureDirectory(uri: string): Promise<void> {
  await FileSystem.makeDirectoryAsync(uri, { idempotent: true, intermediates: true });
}

class LibraryP2PClient {
  private worklet: Worklet | null = null;
  private client: WorkerClient | null = null;
  private startPromise: Promise<void> | null = null;
  private listeners = new Set<Listener>();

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
        '--device-name=Adnan Prompt Library',
        '--device-type=phone',
      ];

      const worklet = new Worklet();
      this.worklet = worklet;
      worklet.start('/adnan-library-p2p.bundle', WORKLET_BUNDLE, args);

      const client = createTransferWorkerClient(
        worklet.IPC as unknown as TransferWorkerProcess,
        {
          onEvent: event => {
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

  async shareFiles(files: Array<{ path: string; name: string }>): Promise<number> {
    const client = await this.getClient();
    const result = await client.shareFiles(files.map(file => ({
      path: nativePath(file.path),
      name: file.name,
      kind: 'file' as const,
    })));
    return result.acceptedFiles;
  }

  async downloadFiles(
    transferId: string,
    files: Array<{ fileId: string; name: string; size: number }>,
  ): Promise<Array<{ fileName: string; ok: boolean; savedTo?: string; message?: string }>> {
    const client = await this.getClient();
    const documentRoot = FileSystem.documentDirectory;
    if (!documentRoot) throw new Error('App document storage is unavailable.');
    const root = documentRoot + 'connected-library-inbox/';
    await ensureDirectory(root);
    const result = await client.downloadFiles(files.map(file => ({
      transferId,
      fileId: file.fileId,
      name: file.name,
      size: file.size,
      path: nativePath(root + file.name),
      targetDir: nativePath(root),
      overwrite: false,
    })));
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
