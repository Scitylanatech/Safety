import express from 'express';
import cors from 'cors';
import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import * as db from './db.js';
import { UPLOAD_DIR } from './db.js';
import { sendSms } from './sms.js';
import { alertEmail, sendEmail } from './mail.js';
import { cleanEmergency, cleanLang, cleanTz, smsFor } from './smsText.js';
import { incidentPage, ridePage } from './pages.js';
import { privacyPage, termsPage } from './legal.js';
import { readPlate } from './plate.js';
import { alertNearby, logPhotoView, nearbyPage, nearbyRouter } from './nearby.js';
import { hotspotMapPage, hotspotsRouter } from './hotspots.js';
import { fixAudioFile, fixVideoFile, repairAudioFiles } from './audioType.js';
import { donateInfo } from './donate.js';
import { startNewsletterSchedule, userFromUnsubscribe } from './newsletter.js';
import { layout } from './pages.js';
import { nearestStations, policeLines } from './police.js';
import { adminRouter } from './admin.js';
import { knownUserId, usersRouter } from './users.js';
import { isPaid, SHORT_CHECKIN_MS } from './plans.js';
import { PUBLIC_BASE } from './brand.js';
import { EMERGENCY_TYPES, cleanGender, cleanSituation, cleanType } from './emergency.js';

const PORT = Number(process.env.PORT || 4000);
// The address contacts open from their SMS. Must be reachable from the internet in production.
const CONFIGURED_URL = PUBLIC_BASE;
// Links in SMS must point at the public address. Use the configured one, else the address the request came in on.
const publicUrl = (req) => CONFIGURED_URL || `${req.protocol}://${req.get('host')}`;
const MAX_CONTACTS = 5;

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '200kb' }));

const newId = () => crypto.randomBytes(12).toString('base64url');

// ---------- uploads ----------
const ALLOWED = /^(image\/(jpeg|png|webp|heic)|audio\/(mp4|m4a|x-m4a|aac|mpeg|webm|ogg|3gpp|wav)|video\/(mp4|webm))$/;
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => {
      const ext = (path.extname(file.originalname) || '').replace(/[^.\w]/g, '').slice(0, 6);
      cb(null, newId() + ext);
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024, files: 12 },
  // Browsers send e.g. "audio/webm;codecs=opus", so compare without parameters.
  fileFilter: (_req, file, cb) => cb(null, ALLOWED.test(file.mimetype.split(';')[0].trim().toLowerCase())),
});

// ---------- tiny in-memory rate limiter (per IP) ----------
const hits = new Map();
function rateLimit(max, windowMs) {
  return (req, res, next) => {
    // Behind Cloudflare, req.ip is Cloudflare's address, shared by many people: use the visitor's.
    const key = `${req.path}:${req.get('cf-connecting-ip') || req.ip}`;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) return res.status(429).json({ error: 'Too many requests' });
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

// ---------- validation helpers ----------
const isEmail = (e) => typeof e === 'string' && e.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(e);
const isPhone = (p) => typeof p === 'string' && /^\+?\d{10,15}$/.test(p.replace(/[\s-]/g, ''));
function parseLocation(l) {
  if (!l || !Number.isFinite(+l.lat) || !Number.isFinite(+l.lng)) return undefined;
  return {
    lat: +(+l.lat).toFixed(6),
    lng: +(+l.lng).toFixed(6),
    accuracy: Number.isFinite(+l.accuracy) ? +l.accuracy : undefined,
    address: typeof l.address === 'string' ? l.address.slice(0, 200) : undefined,
    at: Date.now(),
  };
}
/** Metres between two points. */
const metres = (a, b) => {
  const rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};
const MAX_POINTS = 2000;
/**
 * Live location: add a point to a trail. A phone that has not moved (within its own accuracy, or 15 m)
 * only refreshes the last point's time, so standing still for an hour doesn't fill the store.
 */
function addPoint(list, loc) {
  if (!loc) return;
  const last = list[list.length - 1];
  if (last && metres(last, loc) < Math.max(15, Math.min(loc.accuracy || 0, 60)) && !loc.address) {
    last.at = loc.at;
    if (loc.accuracy && (!last.accuracy || loc.accuracy < last.accuracy)) last.accuracy = loc.accuracy;
  } else list.push(loc);
  if (list.length > MAX_POINTS) list.splice(1, list.length - MAX_POINTS); // keep the first point: where it started
}
/** What the contacts' page polls: the trail so far and whether sharing is still on. */
const liveJson = (points, live, extra = {}) => ({
  live,
  points: (points || []).slice(-400).map((l) => ({ lat: l.lat, lng: l.lng, accuracy: l.accuracy, at: l.at })),
  address: points?.[points.length - 1]?.address,
  ...extra,
});

const parseJson = (s) => {
  try {
    return typeof s === 'string' ? JSON.parse(s) : s || {};
  } catch {
    return {};
  }
};
const cleanText = (s, n = 200) => (typeof s === 'string' ? s.trim().slice(0, n) : '');
/** SOS contacts as sent by the app: name, phone and relationship. Admins see these during an alert. */
const parseContacts = (list) =>
  (Array.isArray(list) ? list : [])
    .filter((c) => isPhone(c?.phone))
    .slice(0, MAX_CONTACTS)
    .map((c) => ({
      name: cleanText(c.name, 60) || undefined,
      phone: c.phone.replace(/[\s-]/g, ''),
      email: isEmail(c.email?.trim()) ? c.email.trim().toLowerCase() : undefined,
      relation: cleanText(c.relation, 40) || undefined,
    }));

/**
 * Tell a person's contacts: a text to every phone (when an SMS provider is set up) and an email to every
 * contact with an email address. Resolves to how many contacts were reached by at least one of the two.
 */
async function alertContacts(target, text, emailOpts) {
  const contacts = target.contacts?.length ? target.contacts : (target.phones || []).map((phone) => ({ phone }));
  const email = alertEmail({ text, ...emailOpts });
  const results = await Promise.all(
    contacts.map(async (c) => {
      const texted = (await sendSms([c.phone], text)) > 0;
      let emailed = false;
      if (c.email) {
        try {
          await sendEmail({ to: c.email, ...email });
          emailed = true;
        } catch (e) {
          console.error('[email] alert failed:', e.message);
        }
      }
      return { texted, emailed };
    }),
  );
  return {
    reached: results.filter((r) => r.texted || r.emailed).length,
    texted: results.filter((r) => r.texted).length,
    emailed: results.filter((r) => r.emailed).length,
  };
}

// ---------- app users & Google sign-in ----------
app.use('/api', usersRouter(rateLimit));
app.use('/api', nearbyRouter(rateLimit));
app.use('/api', hotspotsRouter(rateLimit));
app.get('/hotspots/map', hotspotMapPage);

// ---------- brain break: game ideas from users ----------
app.post('/api/game-ideas', rateLimit(5, 60 * 60_000), async (req, res) => {
  const text = String(req.body?.text || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (text.length < 3) return res.status(400).json({ error: 'Write your idea first.' });
  const id = newId();
  await db.put('gameIdeas', id, {
    id,
    at: Date.now(),
    text,
    name: String(req.body?.name || '').trim().slice(0, 80) || undefined,
    userId: knownUserId(req.body?.userId),
    lang: cleanLang(req.body?.lang),
  });
  res.json({ ok: true });
});

// ---------- police stations ----------
app.get('/api/police', rateLimit(60, 60 * 60_000), async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return res.status(400).json({ error: 'lat and lng are required' });
  }
  try {
    res.json({ stations: await nearestStations(lat, lng) });
  } catch (e) {
    console.error('[police]', e.message);
    res.status(502).json({ error: 'Police station lookup unavailable' });
  }
});

// ---------- rides ----------
// Photos taken before entering a vehicle. Stored server-side so they survive if the phone is taken.
app.post('/api/rides', rateLimit(20, 60 * 60_000), upload.array('photos', 10), async (req, res) => {
  const meta = parseJson(req.body.meta);
  const labels = Array.isArray(meta.photos) ? meta.photos : [];
  const id = newId();
  const ride = await db.put('rides', id, {
    id,
    name: cleanText(meta.name, 60) || 'A SafeNg user',
    userId: knownUserId(meta.userId),
    plate: cleanText(meta.plate, 20),
    lang: cleanLang(meta.lang),
    tz: cleanTz(meta.tz),
    notes: cleanText(meta.notes, 300),
    startLocation: parseLocation(meta.location),
    createdAt: Date.now(),
    photos: (req.files || []).map((f, i) => ({
      file: f.filename,
      label: cleanText(labels[i]?.label, 40) || 'Photo',
      takenAt: Number(labels[i]?.takenAt) || Date.now(),
      location: parseLocation(labels[i]?.location),
    })),
  });
  const url = `${publicUrl(req)}/r/${id}`;
  // Optional: text the contacts that a ride has started, with the vehicle photos link.
  let notified = 0;
  if (meta.notify) {
    const contacts = parseContacts(meta.contacts);
    const { t } = smsFor(ride);
    const text = [ride.plate ? t('ridePlate', { name: ride.name, plate: ride.plate }) : t('ride', { name: ride.name })];
    if (ride.startLocation) text.push(t('from', { link: mapLink(ride.startLocation) }));
    text.push(t('carPhotos', { url }));
    notified = (await alertContacts({ contacts }, text.join('\n'), emailBits(t, 'subjRide', ride.name, url, false))).reached;
  }
  res.json({ id, url, notified });
});

// Live location during a shared ride, until the person taps "I've arrived".
app.post('/api/rides/:id/location', rateLimit(1500, 60 * 60_000), async (req, res) => {
  const ride = db.get('rides', req.params.id);
  if (!ride || ride.endedAt) return res.status(404).json({ error: 'Ride not found or already ended' });
  const loc = parseLocation(req.body);
  await db.update('rides', ride.id, (x) => addPoint((x.locations ??= ride.startLocation ? [ride.startLocation] : []), loc));
  res.json({ ok: true });
});

app.post('/api/rides/:id/end', rateLimit(60, 60 * 60_000), async (req, res) => {
  const ride = db.get('rides', req.params.id);
  if (!ride) return res.status(404).json({ error: 'Not found' });
  if (!ride.endedAt) await db.update('rides', ride.id, (x) => void (x.endedAt = Date.now()));
  res.json({ ok: true });
});

// ---------- plate reading ----------
// The app sends the plate (or whole-car) photo here to suggest the plate number. Nothing is stored.
const plateUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
app.post('/api/plate', rateLimit(40, 60 * 60_000), plateUpload.single('photo'), async (req, res) => {
  if (!req.file?.buffer?.length) return res.status(400).json({ error: 'photo required' });
  const found = await Promise.race([readPlate(req.file.buffer), new Promise((r) => setTimeout(() => r(null), 25_000))]);
  res.json(found || { plate: null });
});

// ---------- SOS ----------
const mapLink = (l) => `https://maps.google.com/?q=${l.lat},${l.lng}`;
/** Language, time zone and local emergency number the app sent, kept with the alert for later texts. */
/** The signed-in user's verified email (following merged accounts), if any. */
function userEmail(userId) {
  let u = userId && db.get('users', userId);
  for (let i = 0; u?.mergedInto && i < 5; i++) u = db.get('users', u.mergedInto);
  return u?.email || u?.google?.email;
}

/** Email the person who raised the alert a copy, so they have a record. Resolves to true if sent. */
async function sendSelfCopy(userId, contacts, text, emailOpts, t) {
  const to = userEmail(userId);
  if (!to || contacts?.some((c) => c.email === to)) return false; // already got it as a contact
  try {
    await sendEmail({
      to,
      ...alertEmail({ ...emailOpts, text: `${t('selfNote')}\n\n${text}`, subject: t('selfSubject', { subject: emailOpts.subject }), footer: undefined }),
    });
    return true;
  } catch (e) {
    console.error('[email] self copy failed:', e.message);
    return false;
  }
}

/** Subject, button and footer for an alert email, in the alert's language. */
const emailBits = (t, subjectKey, name, url, urgent = true) => ({
  subject: t(subjectKey, { name }),
  url,
  button: t('emailButton'),
  footer: t('emailFooter', { name }),
  urgent,
});
const smsPrefs = (b) => ({
  lang: cleanLang(b?.lang),
  tz: cleanTz(b?.tz),
  emergency: cleanEmergency(b?.emergency),
  emergencyPolice: cleanEmergency({ general: b?.emergency?.police }),
});

function sosMessage(inc, url) {
  const { t, situation, emergency } = smsFor(inc);
  const loc = inc.locations[0];
  const lines = [t(inc.context === 'ride' ? 'sosRide' : 'sos', { name: inc.name })];
  const watch = inc.watchId && db.get('watches', inc.watchId);
  if (watch) lines.push(t('watchOn', { situation: situation(watch) }));
  if (loc) lines.push(t('location', { link: `${mapLink(loc)}${loc.address ? ` (${loc.address})` : ''}` }));
  lines.push(...policeLines(t, inc, loc, emergency));
  lines.push(t('live', { url }));
  lines.push(t('emergency', { number: emergency }));
  return lines.join('\n');
}

app.post('/api/sos', rateLimit(5, 10 * 60_000), async (req, res) => {
  const { name, contacts, location, stations, rideId, watchId, userId, type, gender } = req.body || {};
  const contactList = parseContacts(contacts);
  const phones = contactList.map((c) => c.phone);
  if (!phones.length) return res.status(400).json({ error: 'At least one valid contact phone is required' });

  const id = newId();
  const first = parseLocation(location);
  // If the phone couldn't look up police stations itself, try here, but never delay the SOS more than ~6s.
  let stationList = Array.isArray(stations) ? stations : [];
  if (!stationList.length && first) {
    stationList = (await Promise.race([
      nearestStations(first.lat, first.lng).catch(() => []),
      new Promise((r) => setTimeout(() => r([]), 6000)),
    ]));
  }
  const ride = typeof rideId === 'string' && db.get('rides', rideId) ? rideId : undefined;
  const watch = typeof watchId === 'string' && db.get('watches', watchId);
  const inc = await db.put('incidents', id, {
    id,
    name: cleanText(name, 60) || 'A SafeNg user',
    gender: cleanGender(gender),
    ...smsPrefs(req.body),
    type: cleanType(type) || (ride ? 'one_chance' : undefined),
    context: ride ? 'ride' : watch ? 'watch' : 'anytime',
    phones,
    contacts: contactList,
    rideId: ride,
    watchId: watch ? watch.id : undefined,
    userId: knownUserId(userId),
    stations: stationList.slice(0, 3).map((s) => ({
      name: cleanText(s.name, 80) || 'Police station',
      phone: cleanText(s.phone, 20) || undefined,
      lat: +s.lat,
      lng: +s.lng,
      distanceKm: Number(s.distanceKm).toFixed(1),
    })),
    locations: first ? [first] : [],
    audio: [],
    createdAt: Date.now(),
    resolved: false,
  });

  // An SOS replaces the watch's check-in timer, so contacts don't also get a missed check-in alert.
  if (watch && !watch.endedAt) await db.update('watches', watch.id, (w) => void Object.assign(w, { endedAt: Date.now(), endedBy: 'sos', sosIncidentId: id }));

  const url = `${publicUrl(req)}/i/${id}`;
  const message = sosMessage(inc, url);
  const { t } = smsFor(inc);
  const bits = emailBits(t, 'subjSos', inc.name, url);
  const [{ reached, texted, emailed }, self] = await Promise.all([
    alertContacts(inc, message, bits),
    sendSelfCopy(inc.userId, inc.contacts, message, bits, t),
  ]);
  // Gold members: also alert SafeNg helpers within 5 km (the shared security force).
  const nearby = await alertNearby(inc, publicUrl(req)).catch((e) => (console.error('[nearby]', e), 0));
  await db.update('incidents', id, (i) => void Object.assign(i, { texted, emailed, selfCopy: self || undefined, nearby: nearby || undefined }));
  res.json({ id, url, sent: reached, texted, emailed, self, nearby, message });
});

// ---------- test SOS ----------
// Lets people check their contacts really get alerts. Clearly marked as a test, no incident is created,
// and each user may send at most SOS_TEST_MAX tests in any SOS_TEST_WINDOW.
const SOS_TEST_MAX = 2;
const SOS_TEST_WINDOW = 72 * 60 * 60_000;
const sosTestState = (userId) => {
  const rec = db.get('sosTests', userId);
  const recent = (rec?.sends || []).filter((t) => Date.now() - t < SOS_TEST_WINDOW);
  return {
    left: Math.max(0, SOS_TEST_MAX - recent.length),
    max: SOS_TEST_MAX,
    nextAt: recent.length >= SOS_TEST_MAX ? Math.min(...recent) + SOS_TEST_WINDOW : null,
    recent,
  };
};

app.get('/api/sos/test', rateLimit(120, 60 * 60_000), (req, res) => {
  const userId = knownUserId(req.query.userId);
  if (!userId) return res.status(400).json({ error: 'not_registered' });
  const { left, max, nextAt } = sosTestState(userId);
  res.json({ left, max, nextAt });
});

app.post('/api/sos/test', rateLimit(6, SOS_TEST_WINDOW), async (req, res) => {
  const b = req.body || {};
  const userId = knownUserId(b.userId);
  if (!userId) return res.status(400).json({ error: 'not_registered' });
  const contacts = parseContacts(b.contacts);
  if (!contacts.length) return res.status(400).json({ error: 'At least one valid contact phone is required' });
  const state = sosTestState(userId);
  if (!state.left) return res.status(429).json({ error: 'test_limit', left: 0, max: state.max, nextAt: state.nextAt });
  // Count the test before sending, so two quick taps can't both get through.
  await db.put('sosTests', userId, { id: userId, sends: [...state.recent, Date.now()] });

  const name = cleanText(b.name, 60) || 'A SafeNg user';
  const prefs = smsPrefs(b);
  const { t } = smsFor(prefs);
  const joinUrl = PUBLIC_BASE || publicUrl(req);
  const message = t('testSms', { name, url: joinUrl });
  const bits = { subject: t('subjTest', { name }), url: joinUrl, button: t('joinButton'), footer: t('emailFooter', { name }), urgent: false };
  const [{ reached, texted, emailed }, self] = await Promise.all([
    alertContacts({ contacts }, message, bits),
    sendSelfCopy(userId, contacts, message, bits, t),
  ]);
  await db.update('sosTests', userId, (r) => void (r.last = { at: Date.now(), contacts: contacts.length, reached, texted, emailed }));
  const after = sosTestState(userId);
  res.json({ sent: reached, texted, emailed, self, left: after.left, max: after.max, nextAt: after.nextAt, message });
});

// The person says what is happening (after the SOS went out). Shown on the contacts' page and in admin.
app.post('/api/sos/:id/type', rateLimit(30, 60 * 60_000), async (req, res) => {
  const type = cleanType(req.body?.type);
  if (!type) return res.status(400).json({ error: 'Unknown emergency type' });
  const inc = await db.update('incidents', req.params.id, (i) => {
    i.type = type;
    i.typeAt = Date.now();
  });
  if (!inc) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true });
});

app.post('/api/sos/:id/audio', rateLimit(240, 60 * 60_000), upload.single('audio'), async (req, res) => {
  const inc = db.get('incidents', req.params.id);
  if (!inc || !req.file) return res.status(404).json({ error: 'Not found' });
  const loc = parseLocation(parseJson(req.body.location));
  await db.update('incidents', inc.id, (i) => {
    // SOS clips are video with sound when the phone allows the camera, otherwise sound only.
    if (req.body.kind === 'video') i.audio.push({ file: fixVideoFile(req.file.filename), at: Date.now(), video: true });
    else i.audio.push({ file: fixAudioFile(req.file.filename), at: Date.now() });
    addPoint(i.locations, loc);
  });
  res.json({ ok: true, count: inc.audio.length });
});

// Live location while the SOS is open (the app sends one as the phone moves, and a heartbeat when still).
app.post('/api/sos/:id/location', rateLimit(1500, 60 * 60_000), async (req, res) => {
  const loc = parseLocation(req.body);
  const inc = await db.update('incidents', req.params.id, (i) => addPoint(i.locations, loc));
  if (!inc) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true, live: !inc.resolved });
});

app.post('/api/sos/:id/resolve', async (req, res) => {
  const inc = await db.update('incidents', req.params.id, (i) => {
    i.resolved = true;
    i.resolvedAt = Date.now();
  });
  if (!inc) return res.status(404).json({ error: 'Not found' });
  const { t } = smsFor(inc);
  const url = `${publicUrl(req)}/i/${inc.id}`;
  await alertContacts(inc, t('safe', { name: inc.name, url }), emailBits(t, 'subjSafe', inc.name, url, false));
  res.json({ ok: true });
});

// ---------- crime reports ----------
app.post(
  '/api/reports',
  rateLimit(20, 60 * 60_000),
  upload.fields([{ name: 'photos', maxCount: 6 }, { name: 'audio', maxCount: 1 }]),
  async (req, res) => {
    const meta = parseJson(req.body.meta);
    const id = newId();
    await db.put('reports', id, {
      id,
      category: cleanText(meta.category, 40),
      // Anonymous means anonymous: never link the report to a user.
      userId: meta.anonymous ? undefined : knownUserId(meta.userId),
      description: cleanText(meta.description, 2000),
      location: parseLocation(meta.location),
      occurredAt: Number(meta.occurredAt) || Date.now(),
      anonymous: !!meta.anonymous,
      reporter: meta.anonymous ? undefined : cleanText(meta.name, 60),
      photos: (req.files?.photos || []).map((f) => f.filename),
      audio: fixAudioFile(req.files?.audio?.[0]?.filename),
      createdAt: Date.now(),
    });
    res.json({ id });
  },
);

// ---------- pages for contacts ----------
// ---------- safety watch ----------
// A check-in timer for situations that aren't a ride (walking home, meeting someone new, at home).
// The server keeps the timer, so contacts are alerted even if the phone is taken or switched off.
const WATCH_GRACE = Number(process.env.WATCH_GRACE_MS) || 5 * 60_000; // contacts are texted this long after a missed check-in
const MAX_WATCH = 24 * 60 * 60_000;
// 5 and 10 minute check-ins are a paid feature (Silver and Gold). A few minutes of slack because the
// app computes the deadline when the button is tapped, so a 30 minute timer arrives as 29-and-a-bit.
const needsPaidPlan = (deadline) => deadline && deadline - Date.now() < SHORT_CHECKIN_MS - 3 * 60_000;
const planRefusal = (res) =>
  res.status(402).json({ error: 'plan_required', message: '5 and 10 minute check-ins need a Silver or Gold plan.' });
const cleanDeadline = (d) => (Number.isFinite(+d) && +d > Date.now() && +d < Date.now() + MAX_WATCH ? Math.round(+d) : null);

app.post('/api/watch', rateLimit(20, 60 * 60_000), async (req, res) => {
  const b = req.body || {};
  const contactList = parseContacts(b.contacts);
  const phones = contactList.map((c) => c.phone);
  if (!phones.length) return res.status(400).json({ error: 'At least one valid contact phone is required' });
  if (needsPaidPlan(cleanDeadline(b.deadline)) && !isPaid(db.get('users', knownUserId(b.userId)))) return planRefusal(res);
  const id = newId();
  const loc = parseLocation(b.location);
  const w = await db.put('watches', id, {
    id,
    name: cleanText(b.name, 60) || 'A SafeNg user',
    gender: cleanGender(b.gender),
    ...smsPrefs(b),
    userId: knownUserId(b.userId),
    phones,
    contacts: contactList,
    situation: cleanSituation(b.situation),
    note: cleanText(b.note, 200) || undefined,
    deadline: cleanDeadline(b.deadline),
    locations: loc ? [loc] : [],
    checkIns: [],
    baseUrl: publicUrl(req), // for the link in a later missed check-in text
    createdAt: Date.now(),
  });
  let notified = 0;
  if (b.notify) {
    const { t, time, situation } = smsFor(w);
    const lines = [t('watchStart', { name: w.name, situation: situation(w) })];
    if (loc) lines.push(t('location', { link: mapLink(loc) }));
    if (w.deadline) lines.push(t('watchDeadline', { time: time(w.deadline) }));
    notified = (await alertContacts(w, lines.join('\n'), emailBits(t, 'subjWatch', w.name, undefined, false))).reached;
  }
  res.json({ id, notified, deadline: w.deadline });
});

// Check in: "I'm OK". Sets the next deadline (or none). Late check-ins also close the missed check-in alert.
app.post('/api/watch/:id/checkin', rateLimit(120, 60 * 60_000), async (req, res) => {
  const w = db.get('watches', req.params.id);
  if (!w || w.endedAt) return res.status(404).json({ error: 'Watch not found or already ended' });
  const loc = parseLocation(req.body?.location);
  const deadline = cleanDeadline(req.body?.deadline);
  if (needsPaidPlan(deadline) && !isPaid(db.get('users', w.userId))) return planRefusal(res);
  await db.update('watches', w.id, (x) => {
    x.checkIns.push(Date.now());
    addPoint(x.locations, loc);
    x.deadline = deadline;
  });
  await clearMissedAlert(w, req);
  res.json({ ok: true, deadline });
});

// Live location during a safety watch. After a missed check-in it also goes to that alert's page.
app.post('/api/watch/:id/location', rateLimit(1500, 60 * 60_000), async (req, res) => {
  const w = db.get('watches', req.params.id);
  if (!w || w.endedAt) return res.status(404).json({ error: 'Watch not found or already ended' });
  const loc = parseLocation(req.body);
  await db.update('watches', w.id, (x) => addPoint(x.locations, loc));
  const inc = w.incidentId && db.get('incidents', w.incidentId);
  if (inc && !inc.resolved) await db.update('incidents', inc.id, (i) => addPoint(i.locations, loc));
  res.json({ ok: true });
});

app.post('/api/watch/:id/end', rateLimit(60, 60 * 60_000), async (req, res) => {
  const w = db.get('watches', req.params.id);
  if (!w) return res.status(404).json({ error: 'Not found' });
  if (!w.endedAt) await db.update('watches', w.id, (x) => void Object.assign(x, { endedAt: Date.now(), endedBy: 'user' }));
  await clearMissedAlert(w, req);
  res.json({ ok: true });
});

// Photos taken during a watch: the building, the person they're meeting, a car, anything that identifies.
// Kept on the server (so they survive if the phone is taken) and shown to contacts only if an alert goes out.
const WATCH_PHOTO_KINDS = ['place', 'person', 'vehicle', 'other'];
const MAX_WATCH_PHOTOS = 12;
app.post('/api/watch/:id/photos', rateLimit(60, 60 * 60_000), upload.array('photos', 6), async (req, res) => {
  const w = db.get('watches', req.params.id);
  const drop = () => Promise.all((req.files || []).map((f) => fs.promises.unlink(f.path).catch(() => {})));
  if (!w || w.endedAt) {
    await drop();
    return res.status(404).json({ error: 'Watch not found or already ended' });
  }
  const meta = parseJson(req.body.meta);
  const info = Array.isArray(meta.photos) ? meta.photos : [];
  const room = MAX_WATCH_PHOTOS - (w.photos?.length || 0);
  const files = (req.files || []).slice(0, Math.max(0, room));
  await Promise.all((req.files || []).slice(files.length).map((f) => fs.promises.unlink(f.path).catch(() => {})));
  if (!files.length) return res.status(room > 0 ? 400 : 409).json({ error: room > 0 ? 'photos required' : 'photo_limit', max: MAX_WATCH_PHOTOS });
  const added = files.map((f, i) => ({
    file: f.filename,
    kind: WATCH_PHOTO_KINDS.includes(info[i]?.kind) ? info[i].kind : 'other',
    caption: cleanText(info[i]?.caption, 120) || undefined,
    takenAt: Number(info[i]?.takenAt) || Date.now(),
    location: parseLocation(info[i]?.location),
  }));
  const updated = await db.update('watches', w.id, (x) => void (x.photos = [...(x.photos || []), ...added]));
  res.json({ ok: true, saved: added.length, total: updated.photos.length, max: MAX_WATCH_PHOTOS });
});

// A check-in after the alert went out: close that alert, tell contacts, and re-arm the timer.
async function clearMissedAlert(w, req) {
  if (!w.alertedAt) return;
  const inc = db.get('incidents', w.incidentId);
  await db.update('watches', w.id, (x) => {
    x.pastAlerts = [...(x.pastAlerts || []), x.incidentId];
    x.alertedAt = undefined;
    x.incidentId = undefined;
  });
  if (!inc || inc.resolved) return;
  await db.update('incidents', inc.id, (i) => void Object.assign(i, { resolved: true, resolvedAt: Date.now() }));
  const { t } = smsFor(inc);
  const url = `${publicUrl(req)}/i/${inc.id}`;
  await alertContacts(inc, t('checkedIn', { name: inc.name, url }), emailBits(t, 'subjCheckedIn', inc.name, url, false));
}

// Every 30 s: alert contacts for any watch whose check-in time (plus grace) has passed.
// Note: a sleeping free-tier server only runs this once it wakes, so alerts can be late there.
let checkingWatches = false;
async function checkWatches() {
  if (checkingWatches) return;
  checkingWatches = true;
  try {
    for (const w of db.all('watches')) {
      if (w.endedAt || w.alertedAt || !w.deadline || Date.now() < w.deadline + WATCH_GRACE) continue;
      const id = newId();
      const last = w.locations[w.locations.length - 1];
      const stations = last
        ? await Promise.race([nearestStations(last.lat, last.lng).catch(() => []), new Promise((r) => setTimeout(() => r([]), 6000))])
        : [];
      await db.update('watches', w.id, (x) => void Object.assign(x, { alertedAt: Date.now(), incidentId: id }));
      const inc = await db.put('incidents', id, {
        id,
        name: w.name,
        gender: w.gender,
        lang: w.lang,
        tz: w.tz,
        emergency: w.emergency,
        emergencyPolice: w.emergencyPolice,
        type: 'missed_checkin',
        context: 'watch',
        watchId: w.id,
        userId: w.userId,
        phones: w.phones,
        contacts: w.contacts,
        stations: stations.slice(0, 3).map((s) => ({ name: cleanText(s.name, 80) || 'Police station', phone: cleanText(s.phone, 20) || undefined, lat: +s.lat, lng: +s.lng, distanceKm: Number(s.distanceKm).toFixed(1) })),
        locations: [...w.locations],
        audio: [],
        createdAt: Date.now(),
        resolved: false,
      });
      const { t, time, situation, emergency } = smsFor(w);
      const lines = [
        t('missed', { name: w.name, time: time(w.deadline) }),
        t('missedStarted', { time: time(w.createdAt), situation: situation(w) }),
      ];
      if (last) lines.push(t('lastLoc', { time: time(last.at), link: mapLink(last) }));
      lines.push(...policeLines(t, inc, last, emergency));
      lines.push(t('reachNow'));
      const url = `${PUBLIC_BASE || w.baseUrl}/i/${id}`;
      lines.push(t('details', { url }));
      lines.push(t('emergency', { number: emergency }));
      const bits = emailBits(t, 'subjMissed', w.name, url);
      await Promise.all([alertContacts(inc, lines.join('\n'), bits), sendSelfCopy(w.userId, w.contacts, lines.join('\n'), bits, t)]);
      console.log(`[watch] missed check-in alert for watch ${w.id} -> incident ${id}`);
    }
  } catch (e) {
    console.error('[watch] check failed:', e);
  } finally {
    checkingWatches = false;
  }
}
setInterval(checkWatches, Number(process.env.WATCH_CHECK_MS) || 30_000).unref();
setTimeout(checkWatches, 5_000).unref();
startNewsletterSchedule();

// A nearby helper's view of an SOS (rough area only). Car photos on request, signed-in helpers only, logged.
app.get('/near/:token', (req, res) => {
  const ref = db.get('nearbyTokens', req.params.token);
  const inc = ref && db.get('incidents', ref.incidentId);
  const html = nearbyPage(req.params.token, { ride: inc?.rideId && db.get('rides', inc.rideId) });
  if (!html) return res.status(404).send('Not found');
  res.type('html').send(html);
});
app.post('/near/:token/photos', rateLimit(30, 60 * 60_000), async (req, res) => {
  const ref = db.get('nearbyTokens', req.params.token);
  const inc = ref && db.get('incidents', ref.incidentId);
  if (!inc) return res.status(404).send('Not found');
  const ok = await logPhotoView(req.params.token);
  res.type('html').send(nearbyPage(req.params.token, { showPhotos: ok, ride: inc.rideId && db.get('rides', inc.rideId) }));
});

app.get('/api/donate', (_req, res) => res.json(donateInfo()));

// Morning newsletter unsubscribe. A button (POST), so email link scanners can't unsubscribe people by accident.
const unsubPage = (msg, form = '') => layout('SafeNg emails', `<h1>SafeNg morning emails</h1><p>${msg}</p>${form}<p class="muted"><a href="/">SafeNg home</a></p>`);
app.get('/newsletter/unsubscribe/:token', async (req, res) => {
  const u = await userFromUnsubscribe(req.params.token);
  if (!u) return res.status(404).type('html').send(unsubPage('This link is not valid.'));
  if (u.newsletterOff) return res.type('html').send(unsubPage("You're unsubscribed. You won't get morning emails any more."));
  res.type('html').send(unsubPage('Stop the morning prayer and safety tip emails?', `<form method="post"><button class="btn" style="border:0;font:inherit;cursor:pointer;padding:10px 14px;border-radius:8px;background:#0e1a2b;color:#fff">Unsubscribe</button></form><p class="muted">SOS alerts and sign-in codes are not affected.</p>`));
});
app.post('/newsletter/unsubscribe/:token', async (req, res) => {
  const u = await userFromUnsubscribe(req.params.token);
  if (!u) return res.status(404).type('html').send(unsubPage('This link is not valid.'));
  await db.update('users', u.id, (x) => void (x.newsletterOff = true));
  res.type('html').send(unsubPage("Done. You won't get morning emails any more. You can switch them back on in SafeNg → Settings."));
});

app.get('/privacy', (_req, res) => res.type('html').send(privacyPage()));
app.get('/terms', (_req, res) => res.type('html').send(termsPage()));

app.get('/i/:id', (req, res) => {
  const inc = db.get('incidents', req.params.id);
  if (!inc) return res.status(404).send('Not found');
  res.type('html').send(incidentPage(inc, inc.rideId && db.get('rides', inc.rideId), inc.watchId && db.get('watches', inc.watchId)));
});

// Polled by the live map on the contacts' pages. Same unguessable id as the page.
app.get('/i/:id/live', (req, res) => {
  const inc = db.get('incidents', req.params.id);
  if (!inc) return res.status(404).json({ error: 'Not found' });
  res.set('Cache-Control', 'no-store');
  // When anything else on the page changes (a new recording, marked safe), the page reloads itself.
  res.json(liveJson(inc.locations, !inc.resolved, { version: `${inc.audio.length}|${inc.resolved ? 1 : 0}|${inc.type || ''}` }));
});

app.get('/r/:id/live', (req, res) => {
  const ride = db.get('rides', req.params.id);
  if (!ride) return res.status(404).json({ error: 'Not found' });
  res.set('Cache-Control', 'no-store');
  res.json(liveJson(ride.locations || (ride.startLocation ? [ride.startLocation] : []), !ride.endedAt, { version: ride.endedAt ? 'ended' : 'on' }));
});

app.get('/r/:id', (req, res) => {
  const ride = db.get('rides', req.params.id);
  if (!ride) return res.status(404).send('Not found');
  res.type('html').send(ridePage(ride));
});

// Files have random names, so this only serves what someone was given a link to.
// Recordings: say "audio" (not "video") for WebM, and the standard MP4 audio type for .m4a.
const AUDIO_TYPES = { '.m4a': 'audio/mp4', '.webm': 'audio/webm', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.3gp': 'audio/3gpp' };
app.use(
  '/media',
  express.static(UPLOAD_DIR, {
    index: false,
    dotfiles: 'deny',
    maxAge: '1h',
    setHeaders: (res, file) => {
      const lower = file.toLowerCase();
      const type = lower.endsWith('.vid.mp4') ? 'video/mp4' : lower.endsWith('.vid.webm') ? 'video/webm' : AUDIO_TYPES[path.extname(lower)];
      if (type) res.setHeader('Content-Type', type);
    },
  }),
);
repairAudioFiles().catch((e) => console.error('[audio] repair failed:', e.message));

// Logo images for emails, favicons and the admin dashboard.
// The map library for the live-location pages, served from here so an emergency page never waits on
// (or breaks because of) another site.
app.use('/vendor/leaflet', express.static(path.resolve(path.dirname(new URL(import.meta.url).pathname), '../node_modules/leaflet/dist'), { index: false, maxAge: '30d' }));
app.use('/brand', express.static(path.resolve(path.dirname(new URL(import.meta.url).pathname), '../public/brand'), { index: false, maxAge: '7d' }));

// ---------- your own app icon (discreet mode) ----------
// A photo (e.g. a piece of the person's wallpaper) becomes the home-screen icon, under a name they
// choose. The photo is cropped to a square and saved in three sizes; the id is random, so only the
// phone that made it knows the address. Nothing links the icon to an account.
const ICON_DIR = path.join(UPLOAD_DIR, 'icons');
fs.mkdirSync(ICON_DIR, { recursive: true });
const ICON_SIZES = [512, 192, 180];
const iconUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024, files: 1 } });
const isIconId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{16}$/.test(id);
const iconName = (n) => (typeof n === 'string' ? n.replace(/[\u0000-\u001f<>"]/g, '').trim().slice(0, 20) : '') || 'Quiz';

app.post('/api/icons', rateLimit(20, 60 * 60_000), iconUpload.single('photo'), async (req, res) => {
  if (!req.file || !/^image\//.test(req.file.mimetype)) return res.status(400).json({ error: 'Choose a photo (JPEG, PNG or WebP).' });
  let img;
  try {
    const { Jimp } = await import('jimp');
    img = await Jimp.read(req.file.buffer); // applies the photo's EXIF rotation
  } catch {
    return res.status(400).json({ error: "That photo couldn't be read. Try a JPEG or PNG." });
  }
  const side = Math.min(img.width, img.height);
  img.crop({ x: Math.floor((img.width - side) / 2), y: Math.floor((img.height - side) / 2), w: side, h: side });
  const id = crypto.randomBytes(12).toString('base64url');
  for (const size of ICON_SIZES) {
    const buf = await img.clone().resize({ w: size, h: size }).getBuffer('image/png');
    fs.writeFileSync(path.join(ICON_DIR, `${id}-${size}.png`), buf);
  }
  const name = iconName(req.body?.name);
  await db.put('icons', id, { id, name, createdAt: Date.now() });
  res.json({ id, name });
});

app.get('/icons/:id.webmanifest', (req, res) => {
  const icon = isIconId(req.params.id) && db.get('icons', req.params.id);
  if (!icon) return res.status(404).json({ error: 'Not found' });
  const name = req.query.name ? iconName(String(req.query.name)) : icon.name; // renamed on the phone later
  res.type('application/manifest+json').set('Cache-Control', 'public, max-age=3600').json({
    name,
    short_name: name,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0B1220',
    theme_color: '#0B1220',
    icons: [
      { src: `/icons/${icon.id}-192.png`, sizes: '192x192', type: 'image/png' },
      { src: `/icons/${icon.id}-512.png`, sizes: '512x512', type: 'image/png' },
      { src: `/icons/${icon.id}-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  });
});
app.use('/icons', express.static(ICON_DIR, { index: false, dotfiles: 'deny', maxAge: '30d' }));

app.get('/health', (_req, res) => res.json({ ok: true }));

app.use('/admin', adminRouter());

// Serve the web app (mobile/dist from `npm run build:web`) from the same address, so phones
// need only one link and the app finds the API on its own origin.
const WEB_DIR = path.resolve(process.env.WEB_DIR || '../mobile/dist');
if (fs.existsSync(path.join(WEB_DIR, 'index.html'))) {
  // App code has its version in the file name, so phones may keep it for a year (opens fast, no re-download).
  app.use('/_expo/static', express.static(path.join(WEB_DIR, '_expo/static'), { index: false, immutable: true, maxAge: '365d' }));
  app.use(
    express.static(WEB_DIR, {
      index: 'index.html',
      setHeaders: (res, file) => {
        // The page, the service worker and the manifest must always be checked, so updates reach everyone.
        if (/(\.html|sw\.js|manifest(-discreet)?\.json)$/.test(file)) res.setHeader('Cache-Control', 'no-cache');
        else if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=2592000');
      },
    }),
  );
  app.get(/^\/(?!api\/|media\/).*/, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(WEB_DIR, 'index.html'));
  });
  console.log(`Serving web app from ${WEB_DIR}`);
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err instanceof multer.MulterError ? 400 : 500).json({ error: err.message || 'Server error' });
});

app.listen(PORT, () => console.log(`SafeNg server on port ${PORT} (SMS: ${process.env.SMS_PROVIDER || 'console'})`));
