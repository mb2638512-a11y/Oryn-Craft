const fs = require('node:fs');
const path = require('node:path');
const root = process.cwd();
const packagePath = path.join(root, 'package.json');
const appPath = path.join(root, 'app.json');
const clientPath = path.join(root, 'src/sharing/p2pClient.ts');
const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
const app = JSON.parse(fs.readFileSync(appPath, 'utf8'));
if (!pkg.dependencies || !pkg.dependencies['react-native-bare-kit']) {
  throw new Error('Expected react-native-bare-kit dependency before preparing Android 9 Lite.');
}
delete pkg.dependencies['react-native-bare-kit'];
app.expo.plugins = (app.expo.plugins || []).map(plugin => {
  if (Array.isArray(plugin) && plugin[0] === 'expo-build-properties') {
    return [plugin[0], { ...plugin[1], android: { ...plugin[1].android, minSdkVersion: 28, targetSdkVersion: 36 } }];
  }
  return plugin;
});
fs.writeFileSync(packagePath, JSON.stringify(pkg, null, 2) + '\n');
fs.writeFileSync(appPath, JSON.stringify(app, null, 2) + '\n');
const stub = "/**\n * Android 9 compatibility build: Bare Kit native runtime is intentionally excluded.\n * Nearby Connections is also disabled in the Android 9 Lite variant.\n */\nexport type RendererTransferEvent = Record<string, any>;\nconst unsupported = async (): Promise<never> => {\n  throw new Error('AlterSend direct P2P requires Android 10 or newer. On Android 9, use ORYN Nearby offline sharing.');\n};\nexport const libraryP2P: any = new Proxy({\n  onEvent: (_listener: (event: RendererTransferEvent) => void) => () => {},\n  isPeerConnected: (_peerKey: string) => false,\n  disconnect: async () => {},\n}, {\n  get(target, prop) {\n    if (prop in target) return (target as any)[prop];\n    if (prop === 'then') return undefined;\n    return unsupported;\n  },\n});\n";
fs.writeFileSync(clientPath, stub);
const nearbyPath = path.join(root, 'src/sharing/nearbyTransport.ts');
fs.writeFileSync(nearbyPath, "/**\n * Android 9 Lite: P2P is intentionally unavailable in this build.\n * The native Nearby module is excluded by prepare-android9-lite.cjs.\n */\nconst unsupported = async (): Promise<never> => {\n  throw new Error('Peer-to-peer features require Android 10 or newer. Install ORYN Craft Full on Android 10+.');\n};\nexport async function requestNearbyPermissions(): Promise<void> { return unsupported(); }\nexport function addNearbyListener(_name: string, _listener: (event: any) => void) { return { remove() {} }; }\nexport const startNearbyAdvertising = (_name: string): Promise<boolean> => unsupported();\nexport const startNearbyDiscovery = (): Promise<boolean> => unsupported();\nexport const requestNearbyConnection = (_endpointId: string, _name: string): Promise<boolean> => unsupported();\nexport const acceptNearbyConnection = (_endpointId: string): Promise<boolean> => unsupported();\nexport const rejectNearbyConnection = (_endpointId: string): Promise<boolean> => unsupported();\nexport const stopNearbyAdvertising = (): Promise<boolean> => Promise.resolve(true);\nexport const stopNearbyDiscovery = (): Promise<boolean> => Promise.resolve(true);\nexport async function stopNearbyAll(): Promise<boolean> { return true; }\nexport function registerNearbyTrustedPeer(_endpointId: string, _peerKey: string): void {}\nexport function unregisterNearbyEndpoint(_endpointId: string): void {}\nexport function nearbyPeerForEndpoint(_endpointId: string): string | null { return null; }\nexport function isNearbyPeerConnected(_peerKey: string): boolean { return false; }\nexport const sendNearbyMessage = (_peerKey: string, _messageId: string, _payload: string): Promise<boolean> => unsupported();\nexport function decodeNearbyMessage(_payloadBase64: string): { messageId: string; payload: string } {\n  throw new Error('Nearby P2P is not included in the Android 9 Lite build.');\n}\n");
fs.rmSync(path.join(root, 'modules/oryn-nearby'), { recursive: true, force: true });
app.expo.android.permissions = (app.expo.android.permissions || []).filter(permission =>
  permission !== 'android.permission.ACCESS_WIFI_STATE' &&
  permission !== 'android.permission.CHANGE_WIFI_MULTICAST_STATE'
);
fs.writeFileSync(appPath, JSON.stringify(app, null, 2) + '\n');
console.log('Prepared Android 9 Lite: excluded Bare Kit and Nearby native P2P modules, disabled P2P JS transports, set minSdk 28.');
