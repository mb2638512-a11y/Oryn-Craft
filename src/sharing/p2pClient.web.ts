const WEB_UNAVAILABLE = 'Library Connect direct phone-to-phone P2P currently requires the ORYN Craft Android app. Browser support is not enabled yet.';

export type RendererTransferEvent = any;

const unsupported = async (): Promise<never> => {
  throw new Error(WEB_UNAVAILABLE);
};

const supportedBrowserFallbacks: Record<string, (...args: any[]) => any> = {
  onEvent: () => () => {},
  isPeerConnected: () => false,
  rememberedDevices: async () => [],
  getRelayConfig: async () => ({ enabled: false }),
  ensureWorkspace: async () => {},
  listWorkspaceFiles: async () => [],
  disconnect: async () => {},
};

export const libraryP2P: any = new Proxy(supportedBrowserFallbacks, {
  get(target, property: string | symbol) {
    if (typeof property !== 'string') return undefined;
    if (Object.prototype.hasOwnProperty.call(target, property)) return target[property];
    return unsupported;
  },
});
