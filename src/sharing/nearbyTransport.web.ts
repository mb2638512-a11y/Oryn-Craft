const WEB_UNAVAILABLE = 'Nearby Connections is available in the ORYN Craft Android app, not in a browser.';

const unavailable = async (): Promise<never> => {
  throw new Error(WEB_UNAVAILABLE);
};

export function requestNearbyPermissions(): Promise<void> {
  return unavailable();
}

export function addNearbyListener(_name: string, _listener: (event: any) => void) {
  return { remove() {} };
}

export const startNearbyAdvertising = (_name: string) => unavailable();
export const startNearbyDiscovery = () => unavailable();
export const requestNearbyConnection = (_endpointId: string, _name: string) => unavailable();
export const acceptNearbyConnection = (_endpointId: string) => unavailable();
export const rejectNearbyConnection = (_endpointId: string) => unavailable();
export const stopNearbyAdvertising = async () => true;
export const stopNearbyDiscovery = async () => true;
export const stopNearbyAll = async () => true;

export function registerNearbyTrustedPeer(_endpointId: string, _peerKey: string): void {}
export function unregisterNearbyEndpoint(_endpointId: string): void {}
export function nearbyPeerForEndpoint(_endpointId: string): string | null { return null; }
export function isNearbyPeerConnected(_peerKey: string): boolean { return false; }
export async function sendNearbyMessage(_peerKey: string, _messageId: string, _payload: string): Promise<boolean> { return false; }
export function decodeNearbyMessage(_payloadBase64: string): { messageId: string; payload: string } {
  throw new Error(WEB_UNAVAILABLE);
}
