// Hotspot map for users (Silver and Gold plans): where crime reports and SOS alerts have happened lately,
// anywhere in the world. Points are grouped into areas of about 500 m and only counts are shown: never a
// name, an exact spot, or whether an SOS is still going on.
import crypto from 'node:crypto';
import express from 'express';
import * as db from './db.js';
import { planAtLeast } from './plans.js';
import { userFromToken } from './users.js';

export const HOTSPOT_PLAN = 'silver'; // Silver and Gold
const GRID = 0.005; // degrees, about 550 m
const DAY = 24 * 60 * 60_000;
const RANGES = [1, 7, 30, 90];
const NEAR_KM = 10;

const cellKey = (lat, lng) => `${Math.floor(lat / GRID)}:${Math.floor(lng / GRID)}`;
const ok = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
function km(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Areas with reports or SOS alerts in the last `days` days, busiest first. */
export function hotspotCells(days = 7, now = Date.now()) {
  const since = now - days * DAY;
  const cells = new Map();
  const add = (p, kind, at, category) => {
    if (!ok(p) || !(at >= since)) return;
    const key = cellKey(p.lat, p.lng);
    let c = cells.get(key);
    if (!c) {
      const [y, x] = key.split(':').map(Number);
      // The centre of the area, not the point itself.
      c = { lat: +((y + 0.5) * GRID).toFixed(4), lng: +((x + 0.5) * GRID).toFixed(4), sos: 0, reports: 0, last24h: 0, lastAt: 0, cats: {} };
      cells.set(key, c);
    }
    c[kind]++;
    if (now - at < DAY) c.last24h++;
    if (at > c.lastAt) c.lastAt = at;
    if (category) c.cats[category] = (c.cats[category] || 0) + 1;
  };
  for (const r of db.all('reports')) add(r.location, 'reports', r.createdAt, r.category);
  for (const i of db.all('incidents')) if (!i.test) add(i.locations?.[0], 'sos', i.createdAt);
  return [...cells.values()]
    .map(({ cats, ...c }) => ({
      ...c,
      total: c.sos + c.reports,
      top: Object.entries(cats)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name, count]) => ({ name, count })),
    }))
    .sort((a, b) => b.total - a.total || b.lastAt - a.lastAt)
    .slice(0, 3000);
}

export function hotspotsRouter(rateLimit) {
  const r = express.Router();
  r.get('/hotspots', rateLimit(240, 60 * 60_000), async (req, res) => {
    const user = await userFromToken(req);
    if (!user) return res.status(401).json({ error: 'sign_in' });
    if (!planAtLeast(user, HOTSPOT_PLAN)) return res.status(402).json({ error: 'plan_required', plan: HOTSPOT_PLAN });
    const days = RANGES.includes(Number(req.query.days)) ? Number(req.query.days) : 7;
    const cells = hotspotCells(days);
    const me = { lat: Number(req.query.lat), lng: Number(req.query.lng) };
    const near = ok(me)
      ? cells
          .map((c) => ({ ...c, km: +km(me, c).toFixed(1) }))
          .filter((c) => c.km <= NEAR_KM)
          .sort((a, b) => b.total - a.total || a.km - b.km)
          .slice(0, 20)
      : null;
    res.set('Cache-Control', 'no-store');
    res.json({ days, cells, near, nearKm: NEAR_KM, updatedAt: Date.now() });
  });
  return r;
}

const MAP_TEXT = {
  en: { sos: 'SOS alerts', reports: 'Crime reports', last24: 'in the last 24 hours', last: 'Latest', days: (d) => (d === 1 ? 'Last 24 hours' : `Last ${d} days`), none: 'No incidents in this period.', updated: 'Updated', denied: 'The hotspot map is part of the Silver and Gold plans. Open SafeNg → Plans.', error: 'Could not load the map. Check your connection.', you: 'You are here' },
  pcm: { sos: 'SOS alerts', reports: 'Crime reports', last24: 'for the last 24 hours', last: 'The latest', days: (d) => (d === 1 ? 'Last 24 hours' : `Last ${d} days`), none: 'Nothing happen for this time.', updated: 'Updated', denied: 'The danger spot map na for Silver and Gold plans. Open SafeNg → Plans.', error: 'We no fit load the map. Check your network.', you: 'You dey here' },
  fr: { sos: 'Alertes SOS', reports: 'Signalements de crimes', last24: 'ces dernières 24 heures', last: 'Dernier', days: (d) => (d === 1 ? 'Dernières 24 heures' : `${d} derniers jours`), none: 'Aucun incident sur cette période.', updated: 'Mis à jour', denied: 'La carte des zones à risque fait partie des forfaits Silver et Gold. Ouvrez SafeNg → Forfaits.', error: 'Impossible de charger la carte. Vérifiez votre connexion.', you: 'Vous êtes ici' },
  sw: { sos: 'Tahadhari za SOS', reports: 'Ripoti za uhalifu', last24: 'katika saa 24 zilizopita', last: 'Ya karibuni', days: (d) => (d === 1 ? 'Saa 24 zilizopita' : `Siku ${d} zilizopita`), none: 'Hakuna matukio katika kipindi hiki.', updated: 'Imesasishwa', denied: 'Ramani ya maeneo hatari ni sehemu ya mipango ya Silver na Gold. Fungua SafeNg → Mipango.', error: 'Imeshindwa kupakia ramani. Angalia muunganisho wako.', you: 'Uko hapa' },
  zu: { sos: 'Izexwayiso ze-SOS', reports: 'Imibiko yobugebengu', last24: 'emahoreni angu-24 edlule', last: 'Okwakamuva', days: (d) => (d === 1 ? 'Amahora angu-24 edlule' : `Izinsuku ezingu-${d} ezedlule`), none: 'Azikho izigameko kulesi sikhathi.', updated: 'Kubuyekezwe', denied: 'Imephu yezindawo eziyingozi iyingxenye yezinhlelo ze-Silver ne-Gold. Vula i-SafeNg → Izinhlelo.', error: 'Ayikwazanga ukulayisha imephu. Hlola ukuxhumana kwakho.', you: 'Ulapha' },
  af: { sos: 'SOS-waarskuwings', reports: 'Misdaadverslae', last24: 'in die afgelope 24 uur', last: 'Jongste', days: (d) => (d === 1 ? 'Afgelope 24 uur' : `Afgelope ${d} dae`), none: 'Geen voorvalle in hierdie tydperk nie.', updated: 'Bygewerk', denied: 'Die brandpuntkaart is deel van die Silver- en Gold-planne. Maak SafeNg → Planne oop.', error: 'Kon nie die kaart laai nie. Kyk jou verbinding.', you: 'Jy is hier' },
  sn: { sos: 'Yambiro dzeSOS', reports: 'Mishumo yemhosva', last24: 'mumaawa makumi maviri nemana apfuura', last: 'Zvichangoitika', days: (d) => (d === 1 ? 'Maawa 24 apfuura' : `Mazuva ${d} apfuura`), none: 'Hapana zviitiko panguva iyi.', updated: 'Zvagadziridzwa', denied: 'Mepu yenzvimbo dzine njodzi chikamu chezvirongwa zveSilver neGold. Vhura SafeNg → Zvirongwa.', error: 'Hatina kukwanisa kuvhura mepu. Tarisa kubatana kwako.', you: 'Uri pano' },
};

/**
 * The map page the app shows (inside the app on the web, in the browser on phones). It has no data in it:
 * it reads the user's token from the part of the address after "#" (never sent to the server) and asks
 * /api/hotspots, refreshing every minute.
 */
export function hotspotMapPage(req, res) {
  const lang = MAP_TEXT[req.query.lang] ? req.query.lang : 'en';
  const T = MAP_TEXT[lang];
  const text = { ...T, days: RANGES.reduce((o, d) => ({ ...o, [d]: T.days(d) }), {}) };
  const nonce = crypto.randomBytes(16).toString('base64');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin'); // OpenStreetMap tiles need a Referer
  res.set(
    'Content-Security-Policy',
    `default-src 'self'; script-src 'nonce-${nonce}' https://unpkg.com; style-src 'self' 'unsafe-inline' https://unpkg.com; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'; frame-ancestors 'self'`,
  );
  res.set('Cache-Control', 'no-store');
  res.type('html').send(`<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>SafeNg hotspots</title>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="">
<style>
  html,body{margin:0;height:100%;background:#0b1220;color:#e6edf6;font:14px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
  #bar{position:absolute;z-index:1000;top:8px;left:8px;right:8px;display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  #bar button{border:1px solid #2a3a52;background:#111a2b;color:#e6edf6;border-radius:999px;padding:6px 12px;font:inherit;cursor:pointer}
  #bar button.on{background:#3ee6b5;color:#0b1220;border-color:#3ee6b5;font-weight:700}
  #msg{position:absolute;z-index:1000;bottom:12px;left:8px;right:8px;background:#111a2bee;border:1px solid #2a3a52;border-radius:10px;padding:8px 12px;display:none}
  #map{position:absolute;inset:0}
  .leaflet-popup-content{color:#101828}
</style></head><body>
<div id="map"></div><div id="bar"></div><div id="msg"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="" nonce="${nonce}"></script>
<script nonce="${nonce}">
  const T = ${JSON.stringify(text).replace(/</g, '\\u003c')};
  const hash = new URLSearchParams(location.hash.slice(1));
  const token = hash.get('t') || '';
  let days = Number(hash.get('days')) || 7;
  const me = hash.get('lat') ? [Number(hash.get('lat')), Number(hash.get('lng'))] : null;
  history.replaceState(null, '', location.pathname + location.search); // don't leave the token in the address bar
  const map = L.map('map', { worldCopyJump: true }).setView(me || [9.08, 8.68], me ? 13 : 3);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
  if (me) L.circleMarker(me, { radius: 6, color: '#3ee6b5', fillColor: '#3ee6b5', fillOpacity: 1 }).addTo(map).bindTooltip(T.you);
  const layer = L.layerGroup().addTo(map);
  const msg = document.getElementById('msg');
  const say = (s) => { msg.textContent = s || ''; msg.style.display = s ? 'block' : 'none'; };
  const bar = document.getElementById('bar');
  if (hash.get('embed')) bar.style.display = 'none'; // inside the app, which has its own range buttons
  [1, 7, 30, 90].forEach((d) => {
    const b = document.createElement('button'); b.textContent = T.days[d]; b.dataset.d = d;
    b.onclick = () => { days = d; load(true); }; bar.append(b);
  });
  let first = true;
  async function load(fit) {
    [...bar.children].forEach((b) => b.classList.toggle('on', Number(b.dataset.d) === days));
    try {
      const r = await fetch('/api/hotspots?days=' + days, { headers: { Authorization: 'Bearer ' + token } });
      if (r.status === 401 || r.status === 402) return say(T.denied);
      if (!r.ok) throw new Error();
      const data = await r.json();
      layer.clearLayers();
      const max = Math.max(1, ...data.cells.map((c) => c.total));
      for (const c of data.cells) {
        const color = c.sos ? '#e5322d' : '#f79009';
        const m = L.circle([c.lat, c.lng], { radius: 250 + 450 * Math.sqrt(c.total / max), color, weight: c.last24h ? 3 : 1, fillColor: color, fillOpacity: c.last24h ? 0.55 : 0.3 }).addTo(layer);
        // Built from text, never HTML: report categories are written by users.
        const el = document.createElement('div');
        const line = (s, bold) => { const p = document.createElement('div'); p.textContent = s; if (bold) p.style.fontWeight = '700'; el.append(p); };
        if (c.reports) line(T.reports + ': ' + c.reports, true);
        if (c.sos) line(T.sos + ': ' + c.sos, true);
        for (const t of c.top) line('• ' + t.name + ' (' + t.count + ')');
        if (c.last24h) line(c.last24h + ' ' + T.last24);
        line(T.last + ': ' + new Date(c.lastAt).toLocaleString());
        m.bindPopup(el);
      }
      say(data.cells.length ? '' : T.none);
      if (first && !me && data.cells.length) map.fitBounds(L.featureGroup(layer.getLayers()).getBounds().pad(0.2), { maxZoom: 13 });
      first = false;
    } catch { say(T.error); }
  }
  load(true);
  setInterval(load, 60000);
</script></body></html>`);
}
