// "Help people near me": SafeNg's shared security force.
// - Anyone can opt in as a helper. While the app is open it tells us the helper's rough location.
// - When a Gold member raises an SOS, opted-in helpers within NEARBY_KM get a phone notification
//   (Web Push, free) and an email if signed in, with a private link to /near/:token.
// - Helpers see the rough area and what's happening, never the person's name or exact spot.
//   Signed-in helpers can ask to see the car photos; every view is logged.
import crypto from 'node:crypto';
import express from 'express';
import webpush from 'web-push';
import * as db from './db.js';
import { alertEmail, sendEmail } from './mail.js';
import { layout } from './pages.js';
import { pageFor } from './pageText.js';
import { nearbyT } from './nearbyText.js';
import { cleanLang } from './smsText.js';
import { planOf } from './plans.js';
import { isSignedIn, userFromToken } from './users.js';

export const NEARBY_KM = 5;
const FRESH_MS = 12 * 60 * 60_000; // ignore helpers whose last known location is older than this
const MAX_HELPERS = 300;
const AREA_GRID = 0.005; // ~550 m: what helpers see instead of the exact spot

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const rough = (l) => ({ lat: Math.round(l.lat / AREA_GRID) * AREA_GRID, lng: Math.round(l.lng / AREA_GRID) * AREA_GRID });
const coord = (v, max) => (Number.isFinite(+v) && Math.abs(+v) <= max ? +(+v).toFixed(3) : null); // ~110 m

export function distanceKm(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// VAPID keys identify our server to browsers' push services. From env, or made once and kept in the DB.
async function vapid() {
  let keys = process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
    ? { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY }
    : db.get('meta', 'vapid');
  if (!keys) keys = await db.put('meta', 'vapid', { id: 'vapid', ...webpush.generateVAPIDKeys() });
  return keys;
}
async function setupPush() {
  const k = await vapid();
  webpush.setVapidDetails(`mailto:${process.env.CONTACT_EMAIL || 'info@scitylanalimited.com'}`, k.publicKey, k.privateKey);
  return k;
}

const cleanSubscription = (s) =>
  s && typeof s.endpoint === 'string' && /^https:\/\//.test(s.endpoint) && s.endpoint.length < 1000 && s.keys?.p256dh && s.keys?.auth
    ? { endpoint: s.endpoint, keys: { p256dh: String(s.keys.p256dh).slice(0, 200), auth: String(s.keys.auth).slice(0, 100) } }
    : undefined;

export function nearbyRouter(rateLimit) {
  const r = express.Router();

  r.get('/nearby/key', async (_req, res) => res.json({ publicKey: (await vapid()).publicKey, km: NEARBY_KM }));

  // Join / update / leave. Body: { on, lat?, lng?, lang?, subscription? }
  r.put('/nearby', rateLimit(120, 60 * 60_000), async (req, res) => {
    const user = await userFromToken(req);
    if (!user) return res.status(401).json({ error: 'Not registered' });
    const b = req.body || {};
    if (b.on === false) {
      await db.update('users', user.id, (u) => void delete u.nearby);
      return res.json({ on: false });
    }
    const lat = coord(b.lat, 90);
    const lng = coord(b.lng, 180);
    const sub = cleanSubscription(b.subscription);
    const updated = await db.update('users', user.id, (u) => {
      const n = (u.nearby ??= { on: true, joinedAt: Date.now(), subs: [] });
      n.on = true;
      if (lat !== null && lng !== null) Object.assign(n, { lat, lng, at: Date.now() });
      if (cleanLang(b.lang)) n.lang = b.lang;
      if (sub && !n.subs.some((s) => s.endpoint === sub.endpoint)) n.subs = [...n.subs, sub].slice(-3);
    });
    res.json({ on: true, push: !!updated.nearby.subs.length, email: isSignedIn(updated), km: NEARBY_KM });
  });

  return r;
}

/** Can this incident's SOS go out to nearby helpers? Gold members only. */
export const nearbyAllowed = (inc) => !!inc.userId && planOf(db.get('users', inc.userId)).plan === 'gold';

/**
 * Alert opted-in helpers within NEARBY_KM of a Gold member's SOS. Picks helpers right away and returns
 * how many; the notifications go out in the background so the SOS itself is never slowed down.
 */
export async function alertNearby(inc, baseUrl) {
  const where = inc.locations?.[0];
  if (!where || !nearbyAllowed(inc)) return 0;
  const helpers = db
    .all('users')
    .filter((u) => !u.mergedInto && u.id !== inc.userId && u.nearby?.on && u.nearby.at > Date.now() - FRESH_MS)
    .map((u) => ({ u, km: distanceKm(where, u.nearby) }))
    .filter((h) => h.km <= NEARBY_KM)
    .sort((a, b) => a.km - b.km)
    .slice(0, MAX_HELPERS);
  if (!helpers.length) return 0;

  const tokens = {};
  for (const h of helpers) tokens[crypto.randomBytes(18).toString('base64url')] = { userId: h.u.id, km: Math.max(0.1, Math.round(h.km * 10) / 10) };
  await db.put('nearbyAlerts', inc.id, { id: inc.id, incidentId: inc.id, createdAt: Date.now(), tokens, photoViews: [] });
  for (const token of Object.keys(tokens)) await db.put('nearbyTokens', token, { id: token, incidentId: inc.id });

  (async () => {
    const keys = await setupPush().catch(() => null);
    for (const [token, { userId, km }] of Object.entries(tokens)) {
      const u = db.get('users', userId);
      const t = nearbyT(u?.nearby?.lang);
      const what = inc.type ? pageFor({ lang: u?.nearby?.lang }).t(`type.${inc.type}`) : t('whatDefault');
      const url = `${baseUrl}/near/${token}`;
      for (const sub of keys ? u?.nearby?.subs || [] : []) {
        try {
          await webpush.sendNotification(sub, JSON.stringify({ title: t('pushTitle'), body: t('pushBody', { km, what }), url, tag: `sos-${inc.id}` }), { TTL: 3600, urgency: 'high' });
        } catch (e) {
          // Gone or expired: forget that browser.
          if (e.statusCode === 404 || e.statusCode === 410) await db.update('users', userId, (x) => void (x.nearby && (x.nearby.subs = x.nearby.subs.filter((s) => s.endpoint !== sub.endpoint))));
          else console.error('[nearby] push failed:', e.statusCode || e.message);
        }
      }
      const to = u?.email || u?.google?.email;
      if (to) {
        const text = [t('emailIntro', { km, what }), t('safety', { number: inc.emergency || '112' })].join('\n');
        sendEmail({ to, ...alertEmail({ text, subject: t('subject', { km }), url, button: t('emailButton'), footer: t('footer') }) }).catch((e) => console.error('[nearby] email failed:', e.message));
      }
    }
  })().catch((e) => console.error('[nearby] alert failed:', e));
  return helpers.length;
}

function helperFor(token) {
  const ref = typeof token === 'string' && db.get('nearbyTokens', token);
  const alert = ref && db.get('nearbyAlerts', ref.incidentId);
  const entry = alert?.tokens[token];
  const inc = entry && db.get('incidents', alert.incidentId);
  if (!inc) return null;
  return { alert, entry, inc, helper: db.get('users', entry.userId) };
}

/** The helper's page. With `showPhotos`, the car photos (only for signed-in helpers; logged). */
export function nearbyPage(token, { showPhotos = false, ride } = {}) {
  const found = helperFor(token);
  if (!found) return null;
  const { entry, inc, helper } = found;
  const lang = helper?.nearby?.lang || 'en';
  const t = nearbyT(lang);
  const p = pageFor({ lang, tz: inc.tz });
  const area = inc.locations?.[0] && rough(inc.locations[0]);
  const number = inc.emergency || '112';
  const canSeePhotos = !!helper && isSignedIn(helper);
  const photos = ride?.photos || [];
  const body = `
  <div class="banner ${inc.resolved ? 'ok' : ''}">${inc.resolved ? esc(t('pageResolved')) : esc(t('pageHead', { km: entry.km }))}</div>
  <ul class="facts">
    ${inc.type && inc.type !== 'missed_checkin' ? `<li><strong>${esc(t('happening'))}</strong> ${esc(p.t(`type.${inc.type}`))}</li>` : ''}
  </ul>
  <p class="muted">${esc(t('raised', { time: p.time(inc.createdAt) }))}${inc.resolved ? '' : ` ${esc(t('refresh'))}`}</p>
  <p><b>${esc(t('safety', { number }))}</b></p>
  <p><a class="btn" href="tel:${esc(number)}" style="background:#d92d20">${esc(t('call', { number }))}</a></p>
  ${area ? `<section><h2>${esc(t('area'))}</h2><p class="muted">${esc(t('areaNote'))}</p>
    <a class="btn" href="https://www.google.com/maps/@${area.lat.toFixed(3)},${area.lng.toFixed(3)},16z" target="_blank" rel="noopener">${esc(t('openMap'))}</a></section>` : ''}
  ${photos.length ? `<section><h2>${esc(t('photos'))}</h2><p>${esc(t('photosWhy'))}</p>
    ${ride.plate ? `<p>${esc(t('plate'))} <strong>${esc(ride.plate)}</strong></p>` : ''}
    ${showPhotos && canSeePhotos
      ? `<div class="grid">${photos.map((ph) => `<figure><a href="/media/${esc(ph.file)}"><img src="/media/${esc(ph.file)}" alt="${esc(ph.label)}"></a><figcaption>${esc(ph.label)}</figcaption></figure>`).join('')}</div>`
      : canSeePhotos
        ? `<form method="post" action="/near/${esc(token)}/photos"><button class="btn" style="border:0;font:inherit;cursor:pointer;padding:10px 14px;border-radius:8px;background:#0e1a2b;color:#fff">${esc(t('photosButton'))}</button></form>`
        : `<p class="muted">${esc(t('photosSignIn'))}</p>`}
    <p class="muted">${esc(t('photosLogged'))}</p></section>` : ''}
  <p class="muted" style="margin-top:24px">${esc(t('footer'))}</p>`;
  return layout(t('pageTitle'), body, { refresh: inc.resolved || showPhotos ? undefined : 30, lang });
}

/** Record that a signed-in helper opened the car photos. Returns false if they may not. */
export async function logPhotoView(token) {
  const found = helperFor(token);
  if (!found?.helper || !isSignedIn(found.helper)) return false;
  await db.update('nearbyAlerts', found.alert.id, (a) => {
    a.photoViews.push({ userId: found.helper.id, email: found.helper.email || found.helper.google?.email, at: Date.now(), km: found.entry.km });
  });
  return true;
}
