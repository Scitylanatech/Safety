// Nearest police stations from OpenStreetMap. Asks the SafeNg server first (it identifies itself
// to Overpass and caches results); queries Overpass directly only if the server is unreachable.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_URL } from './api';
import type { GeoPoint, Station } from './types';
import { haversineKm, withTimeout } from './util';

const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const CACHE_KEY = 'safeng:stations';
const CACHE_RADIUS_KM = 2;
const CACHE_MAX_AGE = 24 * 60 * 60_000;

type OverpassEl = { lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

async function query(lat: number, lng: number, radiusM: number): Promise<Station[]> {
  const q = `[out:json][timeout:8];(node["amenity"="police"](around:${radiusM},${lat},${lng});way["amenity"="police"](around:${radiusM},${lat},${lng}););out center tags 40;`;
  let lastErr: unknown;
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(q),
      });
      if (!res.ok) throw new Error(`Overpass ${res.status}`);
      const json = (await res.json()) as { elements: OverpassEl[] };
      return json.elements
        .map((e) => {
          const pLat = e.lat ?? e.center?.lat;
          const pLng = e.lon ?? e.center?.lon;
          if (pLat == null || pLng == null) return null;
          const t = e.tags ?? {};
          return {
            name: t.name || t['name:en'] || t.operator || 'Police station',
            phone: t.phone || t['contact:phone'] || undefined,
            lat: pLat,
            lng: pLng,
            distanceKm: +haversineKm({ lat, lng }, { lat: pLat, lng: pLng }).toFixed(1),
          } as Station;
        })
        .filter((s): s is Station => !!s);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

async function fromServer(p: { lat: number; lng: number }): Promise<Station[]> {
  const res = await fetch(`${API_URL}/api/police?lat=${p.lat}&lng=${p.lng}`);
  if (!res.ok) throw new Error(`Server ${res.status}`);
  return ((await res.json()) as { stations: Station[] }).stations;
}

async function fromOverpass(p: { lat: number; lng: number }, count: number): Promise<Station[]> {
  let found: Station[] = [];
  for (const radius of [5000, 15000, 40000]) {
    found = await query(p.lat, p.lng, radius);
    if (found.length >= count) break;
  }
  return found;
}

export async function findNearestStations(p: { lat: number; lng: number }, count = 3): Promise<Station[]> {
  const found = await fromServer(p).catch(() => fromOverpass(p, count));
  const nearest = found.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, count);
  await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), lat: p.lat, lng: p.lng, stations: nearest }));
  return nearest;
}

/** Cached result if it is close enough to where the user is now. */
export async function cachedStations(p: GeoPoint): Promise<Station[] | undefined> {
  const raw = await AsyncStorage.getItem(CACHE_KEY).catch(() => null);
  if (!raw) return undefined;
  const c = JSON.parse(raw) as { at: number; lat: number; lng: number; stations: Station[] };
  if (Date.now() - c.at > CACHE_MAX_AGE || haversineKm(c, p) > CACHE_RADIUS_KM) return undefined;
  // Distances were computed from the cached point; refresh them from the current one.
  return c.stations.map((s) => ({ ...s, distanceKm: +haversineKm(p, s).toFixed(1) })).sort((a, b) => a.distanceKm - b.distanceKm);
}

/** For the SOS path: cached if possible, otherwise a live lookup capped at `timeoutMs`. */
export async function stationsForSos(p: GeoPoint, timeoutMs = 5000): Promise<Station[]> {
  return (await cachedStations(p)) ?? (await withTimeout(findNearestStations(p), timeoutMs)) ?? [];
}

/** Warm the cache in the background (e.g. when a ride starts) so an SOS is instant. */
export function prefetchStations(p: GeoPoint) {
  cachedStations(p)
    .then((c) => c ?? findNearestStations(p))
    .catch(() => {});
}
