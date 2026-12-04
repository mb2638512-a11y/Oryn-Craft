import { EventEmitter, requireNativeModule } from 'expo-modules-core';
import { PermissionsAndroid, Platform } from 'react-native';
import b4a from 'b4a';

type NativeNearby = {
 startAdvertising(name:string):Promise<boolean>;
 startDiscovery():Promise<boolean>;
 requestConnection(endpointId:string,localName:string):Promise<boolean>;
 acceptConnection(endpointId:string):Promise<boolean>;
 rejectConnection(endpointId:string):Promise<boolean>;
 sendBytes(endpointId:string,payloadBase64:string):Promise<boolean>;
 stopAdvertising():Promise<boolean>;
 stopDiscovery():Promise<boolean>;
 disconnect(endpointId:string):Promise<boolean>;
 stopAll():Promise<boolean>;
 connectedEndpointIds():string[];
};
const native=requireNativeModule<NativeNearby>('OrynNearby');
const emitter:any=new EventEmitter(native as any);
const endpointByPeer=new Map<string,string>();
const peerByEndpoint=new Map<string,string>();

export async function requestNearbyPermissions():Promise<void>{
 if(Platform.OS!=='android')throw new Error('Nearby Connections is currently Android-only.');
 const api=Number(Platform.Version);
 const permissions:string[]=[];
 if(api>=31)permissions.push('android.permission.BLUETOOTH_ADVERTISE','android.permission.BLUETOOTH_CONNECT','android.permission.BLUETOOTH_SCAN');
 if(api>=33)permissions.push('android.permission.NEARBY_WIFI_DEVICES');
 if(api>=29&&api<=32)permissions.push('android.permission.ACCESS_FINE_LOCATION');
 if(api<=28)permissions.push('android.permission.ACCESS_COARSE_LOCATION');
 if(permissions.length){
  const result=await PermissionsAndroid.requestMultiple(permissions as any) as Promise<Record<string,string>>;
  const denied=permissions.filter(permission=>result[permission]!==PermissionsAndroid.RESULTS.GRANTED);
  if(denied.length)throw new Error('Nearby permission denied: '+denied.join(', '));
 }
}
export function addNearbyListener(name:string,listener:(event:any)=>void){return emitter.addListener(name,listener);}
export const startNearbyAdvertising=(name:string)=>native.startAdvertising(name);
export const startNearbyDiscovery=()=>native.startDiscovery();
export const requestNearbyConnection=(endpointId:string,name:string)=>native.requestConnection(endpointId,name);
export const acceptNearbyConnection=(endpointId:string)=>native.acceptConnection(endpointId);
export const rejectNearbyConnection=(endpointId:string)=>native.rejectConnection(endpointId);
export const stopNearbyAdvertising=()=>native.stopAdvertising();
export const stopNearbyDiscovery=()=>native.stopDiscovery();
export async function stopNearbyAll(){const stopped=await native.stopAll();endpointByPeer.clear();peerByEndpoint.clear();return stopped;}
export function registerNearbyTrustedPeer(endpointId:string,peerKey:string){endpointByPeer.set(peerKey.toLowerCase(),endpointId);peerByEndpoint.set(endpointId,peerKey.toLowerCase());}
export function unregisterNearbyEndpoint(endpointId:string){const key=peerByEndpoint.get(endpointId);if(key)endpointByPeer.delete(key);peerByEndpoint.delete(endpointId);}
export function nearbyPeerForEndpoint(endpointId:string){return peerByEndpoint.get(endpointId)||null;}
export function isNearbyPeerConnected(peerKey:string){const endpointId=endpointByPeer.get(peerKey.toLowerCase());return !!endpointId&&native.connectedEndpointIds().includes(endpointId);}
export async function sendNearbyMessage(peerKey:string,messageId:string,payload:string):Promise<boolean>{
 const endpointId=endpointByPeer.get(peerKey.toLowerCase());
 if(!endpointId||!native.connectedEndpointIds().includes(endpointId))return false;
 const wire=JSON.stringify({messageId,payload});
 return native.sendBytes(endpointId,b4a.toString(b4a.from(wire,'utf8'),'base64'));
}
export function decodeNearbyMessage(payloadBase64:string):{messageId:string;payload:string}{
 const value=JSON.parse(b4a.toString(b4a.from(payloadBase64,'base64'),'utf8'));
 if(!value||typeof value.messageId!=='string'||typeof value.payload!=='string')throw new Error('Malformed Nearby message.');
 return value;
}
