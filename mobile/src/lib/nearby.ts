import { Platform } from 'react-native';
import { getNearbyKey, setNearby, type NearbyState } from './api';
import { getFix } from './location';
import type { Lang } from './types';

/* Web Push for "SOS near you" notifications. Native apps get email for now (push needs a native build). */
type PushSub = { toJSON(): unknown };
type Registration = { pushManager: { getSubscription(): Promise<PushSub | null>; subscribe(o: object): Promise<PushSub> } };
const nav = globalThis.navigator as unknown as { serviceWorker?: { register(u: string): Promise<Registration>; ready: Promise<Registration> } } | undefined;
const NotificationApi = (globalThis as unknown as { Notification?: { permission: string; requestPermission(): Promise<string> } }).Notification;

export const pushSupported = () => Platform.OS === 'web' && !!nav?.serviceWorker && 'PushManager' in globalThis && !!NotificationApi;
export const pushPermission = () => (pushSupported() ? NotificationApi!.permission : 'unsupported');

function keyBytes(base64url: string) {
  const b64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/** Ask for notification permission (call straight from a tap) and subscribe this browser. */
async function subscribe(): Promise<unknown | undefined> {
  if (!pushSupported()) return undefined;
  const asked = NotificationApi!.requestPermission(); // must start within the tap for Safari
  if ((await asked) !== 'granted') return undefined;
  const { publicKey } = await getNearbyKey();
  await nav!.serviceWorker!.register('/sw.js');
  const reg = await nav!.serviceWorker!.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
  return sub.toJSON();
}

/** Join: notifications + current location. */
export async function joinNearby(token: string, lang: Lang): Promise<NearbyState> {
  // Some browsers never answer a push subscription (no push service): don't let that block joining.
  const subscription = await Promise.race([subscribe().catch(() => undefined), new Promise<undefined>((r) => setTimeout(() => r(undefined), 12000))]);
  const fix = await getFix({ timeoutMs: 10000 });
  return setNearby(token, { on: true, lat: fix?.lat, lng: fix?.lng, lang, subscription });
}

export const leaveNearby = (token: string) => setNearby(token, { on: false });

/** Tell the server where this helper roughly is (while the app is open). */
export async function pingNearby(token: string, lang: Lang) {
  const fix = await getFix({ fast: true, timeoutMs: 8000 });
  if (fix) await setNearby(token, { on: true, lat: fix.lat, lng: fix.lng, lang });
}
