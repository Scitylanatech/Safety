import * as Location from 'expo-location';
import { Platform } from 'react-native';
import type { GeoPoint } from './types';
import { withTimeout } from './util';

export async function ensureLocationPermission() {
  const current = await Location.getForegroundPermissionsAsync();
  if (current.granted) return true;
  const res = await Location.requestForegroundPermissionsAsync();
  return res.granted;
}

const toPoint = (l: Location.LocationObject): GeoPoint => ({
  lat: l.coords.latitude,
  lng: l.coords.longitude,
  accuracy: l.coords.accuracy ?? undefined,
  at: l.timestamp || Date.now(),
});

/**
 * Get a position without blocking for long. With `fast`, a recent cached fix is used if there
 * is one; otherwise ask the GPS, but give up after `timeoutMs`.
 */
export async function getFix({ fast = false, timeoutMs = 8000 } = {}): Promise<GeoPoint | undefined> {
  if (!(await ensureLocationPermission().catch(() => false))) return undefined;
  if (fast) {
    const last = await withTimeout(Location.getLastKnownPositionAsync({ maxAge: 2 * 60_000 }), 1500);
    if (last) return toPoint(last);
  }
  const cur = await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), timeoutMs);
  return cur ? toPoint(cur) : undefined;
}

/** Adds a human-readable address when the platform can provide one (not on web). */
export async function withAddress(p: GeoPoint): Promise<GeoPoint> {
  if (Platform.OS === 'web') return p;
  const res = await withTimeout(Location.reverseGeocodeAsync({ latitude: p.lat, longitude: p.lng }), 3000);
  const a = res?.[0];
  if (!a) return p;
  const address =
    a.formattedAddress ||
    [a.name !== a.street ? a.name : undefined, a.street, a.district || a.subregion, a.city, a.region]
      .filter(Boolean)
      .join(', ');
  return { ...p, address: address || undefined };
}
