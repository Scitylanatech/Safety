// Nearest police stations from OpenStreetMap via the Overpass API.
// Done server-side so requests carry an honest identifying User-Agent (per the Overpass usage
// policy) and results are cached, instead of every phone hitting Overpass directly.

const ENDPOINTS = (process.env.OVERPASS_URLS || 'https://overpass-api.de/api/interpreter,https://overpass.kumi.systems/api/interpreter')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const USER_AGENT = process.env.OVERPASS_USER_AGENT || `SafeNg/1.0 (${process.env.PUBLIC_URL || 'personal safety app'})`;

const cache = new Map(); // key: rounded lat,lng (~1 km grid)
const CACHE_MS = 24 * 60 * 60_000;

function haversineKm(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

async function query(lat, lng, radius) {
  const q = `[out:json][timeout:8];(node["amenity"="police"](around:${radius},${lat},${lng});way["amenity"="police"](around:${radius},${lat},${lng}););out center tags 40;`;
  let lastErr;
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': USER_AGENT, Accept: 'application/json' },
        body: 'data=' + encodeURIComponent(q),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Overpass ${res.status} from ${url}`);
      const json = await res.json();
      return json.elements
        .map((e) => {
          const pLat = e.lat ?? e.center?.lat;
          const pLng = e.lon ?? e.center?.lon;
          if (pLat == null || pLng == null) return null;
          const t = e.tags || {};
          return {
            name: t.name || t['name:en'] || t.operator || 'Police station',
            phone: t.phone || t['contact:phone'] || undefined,
            lat: pLat,
            lng: pLng,
          };
        })
        .filter(Boolean);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

export async function nearestStations(lat, lng, count = 3) {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const hit = cache.get(key);
  let found = hit && Date.now() - hit.at < CACHE_MS ? hit.stations : undefined;
  if (!found) {
    for (const radius of [5000, 15000, 40000]) {
      found = await query(lat, lng, radius);
      if (found.length >= count) break;
    }
    cache.set(key, { at: Date.now(), stations: found });
  }
  return found
    .map((s) => ({ ...s, distanceKm: +haversineKm({ lat, lng }, s).toFixed(1) }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, count);
}

/** Google Maps search for police around a point: used when no station was found near someone. */
export const policeSearchUrl = (l) => `https://www.google.com/maps/search/police/@${(+l.lat).toFixed(6)},${(+l.lng).toFixed(6)},15z`;

/**
 * The police part of an alert (text, email, WhatsApp): the nearest stations with their phone
 * numbers, or a map search for police near them when none was found, then the police number
 * where it differs from the general emergency one. `t` is an smsFor() translator.
 */
export function policeLines(t, inc, loc, emergency) {
  const lines = [];
  if (inc.stations?.length) {
    lines.push(t('police'));
    inc.stations.forEach((s, i) => lines.push(`${i + 1}. ${s.name} ${s.distanceKm}km${s.phone ? ` ${s.phone}` : ''}`));
  } else if (loc) {
    lines.push(t('policeSearch', { link: policeSearchUrl(loc) }));
  }
  if (inc.emergencyPolice && inc.emergencyPolice !== emergency) lines.push(t('policeLine', { number: inc.emergencyPolice }));
  return lines;
}
