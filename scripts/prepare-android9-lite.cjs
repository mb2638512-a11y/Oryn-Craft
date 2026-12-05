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
    return [plugin[0], { ...plugin[1], android: { ...plugin[1].android, minSdkVersion: 28 } }];
  }
  return plugin;
});
fs.writeFileSync(packagePath, JSON.stringify(pkg, null, 2) + '\n');
fs.writeFileSync(appPath, JSON.stringify(app, null, 2) + '\n');
const stub = "/**\n * Android 9 compatibility build: Bare Kit native runtime is intentionally excluded.\n * Nearby Connections remains available through the separate OrynNearby module.\n */\nexport type RendererTransferEvent = Record<string, any>;\nconst unsupported = async (): Promise<never> => {\n  throw new Error('AlterSend direct P2P requires Android 10 or newer. On Android 9, use ORYN Nearby offline sharing.');\n};\nexport const libraryP2P: any = new Proxy({\n  onEvent: (_listener: (event: RendererTransferEvent) => void) => () => {},\n  isPeerConnected: (_peerKey: string) => false,\n  disconnect: async () => {},\n}, {\n  get(target, prop) {\n    if (prop in target) return (target as any)[prop];\n    if (prop === 'then') return undefined;\n    return unsupported;\n  },\n});\n";
fs.writeFileSync(clientPath, stub);
console.log('Prepared Android 9 Lite: removed Bare Kit native module, kept Nearby Connections, set minSdk 28.');
