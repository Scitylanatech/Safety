/**
 * Live location that keeps going when SafeNg is closed or the phone is locked (Android and iOS apps only;
 * the web build uses backgroundLocation.web.ts, which does nothing).
 *
 * Android: a foreground service with a "SafeNg is sharing your location" notification.
 * iOS: background location mode ("Always" permission), with the blue location indicator.
 *
 * The task is defined when this module loads (imported from the root layout), so the system can wake it
 * even after the app was swiped away. What to send to (an SOS, ride or watch id) is kept in storage.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Alert } from 'react-native';
import { sendLocation, sendRideLocation, sendWatchLocation } from './api';
import type { GeoPoint } from './types';

export type BgTarget = { kind: 'sos' | 'ride' | 'watch'; id: string };
type Stored = BgTarget & { sent?: { lat: number; lng: number; at: number } };

const TASK = 'safeng-live-location';
const KEY = 'safeng:bgLocation';
const ASKED = 'safeng:bgAsked';

// Same pace as the on-screen sharing: send when moved MOVED_M (at most every minGap), else a heartbeat.
const TIMING = {
  sos: { minGap: 4_000, beat: 20_000, accuracy: Location.Accuracy.Highest },
  ride: { minGap: 8_000, beat: 45_000, accuracy: Location.Accuracy.High },
  watch: { minGap: 10_000, beat: 45_000, accuracy: Location.Accuracy.Balanced },
};
const MOVED_M = 20;

const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

const post = (t: BgTarget, p: GeoPoint) => (t.kind === 'sos' ? sendLocation : t.kind === 'ride' ? sendRideLocation : sendWatchLocation)(t.id, p);

TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  const raw = await AsyncStorage.getItem(KEY).catch(() => null);
  if (!raw) return stopBackgroundLocation();
  const t = JSON.parse(raw) as Stored;
  const l = data.locations[data.locations.length - 1];
  const p: GeoPoint = { lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy ?? undefined, at: l.timestamp || Date.now() };
  const { minGap, beat } = TIMING[t.kind];
  const since = t.sent ? Date.now() - t.sent.at : Infinity;
  if (t.sent && since < beat && (since < minGap || metres(t.sent, p) < MOVED_M)) return;
  try {
    await post(t, p);
    await AsyncStorage.setItem(KEY, JSON.stringify({ ...t, sent: { lat: p.lat, lng: p.lng, at: Date.now() } }));
  } catch (e) {
    // The server says this SOS, ride or watch is over: stop sharing. Otherwise offline: the next fix retries.
    if ((e as { status?: number }).status === 404) await stopBackgroundLocation();
  }
});

/** Whether "Allow all the time" (Android) / "Always" (iOS) is on. */
export async function hasBackgroundLocation() {
  try {
    return (await Location.getBackgroundPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export type BgTexts = { title: string; body: string; allow: string; notNow: string };

/**
 * Ask for background location, after a clear explanation first (Google Play requires that disclosure
 * before the system prompt). Resolves true if it is on afterwards.
 */
export async function askBackgroundLocation(texts: BgTexts): Promise<boolean> {
  try {
    if (await hasBackgroundLocation()) return true;
    await AsyncStorage.setItem(ASKED, '1');
    const yes = await new Promise<boolean>((resolve) =>
      Alert.alert(texts.title, texts.body, [
        { text: texts.notNow, style: 'cancel', onPress: () => resolve(false) },
        { text: texts.allow, onPress: () => resolve(true) },
      ], { cancelable: true, onDismiss: () => resolve(false) }),
    );
    if (!yes) return false;
    const fg = await Location.requestForegroundPermissionsAsync();
    if (!fg.granted) return false;
    return (await Location.requestBackgroundPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Whether we already asked once (so a ride or watch doesn't ask every time). */
export const askedBackgroundLocation = async () => (await AsyncStorage.getItem(ASKED).catch(() => null)) === '1';

export type BgNotice = { title: string; body: string };

/**
 * Share this SOS, ride or watch in the background. Resolves false (and changes nothing) if background
 * location isn't allowed or available; the caller then shares while SafeNg is on screen, as before.
 */
export async function startBackgroundLocation(t: BgTarget, notice: BgNotice): Promise<boolean> {
  try {
    if (!(await hasBackgroundLocation())) return false;
    if (!(await Location.isBackgroundLocationAvailableAsync())) return false;
    const raw = await AsyncStorage.getItem(KEY);
    const cur = raw ? (JSON.parse(raw) as Stored) : undefined;
    const running = await Location.hasStartedLocationUpdatesAsync(TASK);
    if (running && cur?.kind === t.kind && cur.id === t.id) return true;
    await AsyncStorage.setItem(KEY, JSON.stringify(t));
    if (running) await Location.stopLocationUpdatesAsync(TASK);
    const { minGap, accuracy } = TIMING[t.kind];
    await Location.startLocationUpdatesAsync(TASK, {
      accuracy,
      timeInterval: minGap,
      distanceInterval: 0,
      pausesUpdatesAutomatically: false,
      activityType: Location.ActivityType.Other,
      showsBackgroundLocationIndicator: true,
      foregroundService: { notificationTitle: notice.title, notificationBody: notice.body, notificationColor: '#3EE6B4', killServiceOnDestroy: false },
    });
    return true;
  } catch {
    await AsyncStorage.removeItem(KEY).catch(() => {});
    return false;
  }
}

/** Stop background sharing (SOS resolved, ride or watch ended). Safe to call when it isn't running. */
export async function stopBackgroundLocation() {
  await AsyncStorage.removeItem(KEY).catch(() => {});
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK);
  } catch {
    // not running
  }
}

export const backgroundLocationSupported = true;
