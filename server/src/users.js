// App users: anonymous registration per install (for counting), optional Google sign-in,
// and a backup of name + SOS contacts for signed-in users. The code word is never stored.
import express from 'express';
import crypto from 'node:crypto';
import * as db from './db.js';
import { googleClientIds, verifyGoogleIdToken } from './google.js';

const isInstallId = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(s);
const clean = (s, n) => (typeof s === 'string' ? s.trim().slice(0, n) : '');
const PLATFORMS = ['android', 'ios', 'web'];
const newId = () => crypto.randomBytes(9).toString('base64url');

// ---------- device tokens ----------
async function secret() {
  let s = db.get('meta', 'userTokenSecret');
  if (!s) s = await db.put('meta', 'userTokenSecret', { value: crypto.randomBytes(32).toString('hex') });
  return s.value;
}
const sign = async (v) => crypto.createHmac('sha256', await secret()).update(v).digest('base64url');
const tokenFor = async (userId) => `${userId}.${await sign(`user:${userId}`)}`;

/** The user a bearer token belongs to, or undefined. */
async function userFromToken(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const [userId, sig] = token.split('.');
  if (!userId || !sig) return undefined;
  const expected = await sign(`user:${userId}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return undefined;
  return db.get('users', userId);
}

/** Active (not merged) users, newest first. */
export const listAppUsers = () => db.all('users').filter((u) => !u.mergedInto);

/** A user id the app sent along with an SOS/ride/report, if it is real. */
export const knownUserId = (id) => (typeof id === 'string' && db.get('users', id) ? id : undefined);

const findByInstall = (installId) => db.all('users').find((u) => !u.mergedInto && u.installIds?.includes(installId));
const findByGoogle = (sub) => db.all('users').find((u) => !u.mergedInto && u.google?.sub === sub);

const publicUser = (u) => ({
  id: u.id,
  google: u.google ? { email: u.google.email, name: u.google.name, picture: u.google.picture } : undefined,
});

export function usersRouter(rateLimit) {
  const r = express.Router();

  r.get('/config', (_req, res) => res.json({ googleClientId: googleClientIds()[0] || null }));

  // Called by the app on open. Creates the user on first launch, then just updates "last seen".
  r.post('/users/register', rateLimit(60, 60 * 60_000), async (req, res) => {
    const { installId, name, platform, contactsCount, appVersion } = req.body || {};
    if (!isInstallId(installId)) return res.status(400).json({ error: 'installId required' });
    const fields = {
      name: clean(name, 60) || undefined,
      platform: PLATFORMS.includes(platform) ? platform : 'unknown',
      contactsCount: Math.max(0, Math.min(5, Number(contactsCount) || 0)),
      appVersion: clean(appVersion, 20) || undefined,
      lastSeenAt: Date.now(),
    };
    let user = findByInstall(installId);
    if (user) {
      user = await db.update('users', user.id, (u) => void Object.assign(u, fields));
    } else {
      const id = newId();
      user = await db.put('users', id, { id, createdAt: Date.now(), installIds: [installId], ...fields });
    }
    res.json({ userId: user.id, token: await tokenFor(user.id), user: publicUser(user) });
  });

  // "Sign in with Google": link this install to the Google account and return any backup.
  r.post('/auth/google', rateLimit(30, 60 * 60_000), async (req, res) => {
    const { credential, installId } = req.body || {};
    if (!isInstallId(installId)) return res.status(400).json({ error: 'installId required' });
    let claims;
    try {
      claims = await verifyGoogleIdToken(credential);
    } catch (e) {
      return res.status(401).json({ error: e.message });
    }
    const google = { sub: claims.sub, email: String(claims.email).toLowerCase(), name: clean(claims.name, 80), picture: clean(claims.picture, 500) };

    const current = findByInstall(installId);
    let user = findByGoogle(google.sub);
    if (user && current && current.id !== user.id) {
      // Same person on a new phone (or after reinstalling): fold this install into their account.
      await db.update('users', current.id, (u) => {
        u.installIds = u.installIds.filter((i) => i !== installId);
        if (!u.installIds.length) u.mergedInto = user.id;
      });
      user = await db.update('users', user.id, (u) => {
        u.installIds = [...new Set([...(u.installIds || []), installId])];
        u.google = google;
        u.lastSeenAt = Date.now();
      });
    } else if (user) {
      user = await db.update('users', user.id, (u) => {
        u.installIds = [...new Set([...(u.installIds || []), installId])];
        u.google = google;
        u.lastSeenAt = Date.now();
      });
    } else if (current) {
      user = await db.update('users', current.id, (u) => {
        u.google = google;
        u.googleLinkedAt = Date.now();
      });
    } else {
      const id = newId();
      user = await db.put('users', id, { id, createdAt: Date.now(), lastSeenAt: Date.now(), installIds: [installId], google, googleLinkedAt: Date.now() });
    }
    res.json({ userId: user.id, token: await tokenFor(user.id), user: publicUser(user), backup: user.backup || null });
  });

  // Back up name + SOS contacts (signed-in users only).
  r.put('/users/backup', rateLimit(120, 60 * 60_000), async (req, res) => {
    const user = await userFromToken(req);
    if (!user) return res.status(401).json({ error: 'Not signed in' });
    if (!user.google) return res.status(403).json({ error: 'Sign in with Google to back up' });
    const contacts = (Array.isArray(req.body?.contacts) ? req.body.contacts : [])
      .slice(0, 5)
      .map((c) => ({ name: clean(c?.name, 60), phone: clean(c?.phone, 20), relation: clean(c?.relation, 40) || undefined }))
      .filter((c) => c.name && /^\+?\d{10,15}$/.test(c.phone));
    await db.update('users', user.id, (u) => {
      u.backup = { name: clean(req.body?.name, 60), contacts, at: Date.now() };
      u.contactsCount = contacts.length;
    });
    res.json({ ok: true, at: Date.now() });
  });

  // Sign out on this device: move the install to a fresh anonymous profile. The Google account
  // (and its backup) stays on the server for the next sign-in.
  r.post('/auth/signout', rateLimit(30, 60 * 60_000), async (req, res) => {
    const user = await userFromToken(req);
    const { installId } = req.body || {};
    if (!isInstallId(installId)) return res.status(400).json({ error: 'installId required' });
    if (user?.installIds?.includes(installId)) {
      await db.update('users', user.id, (u) => void (u.installIds = u.installIds.filter((i) => i !== installId)));
    }
    const id = newId();
    const fresh = await db.put('users', id, {
      id,
      createdAt: Date.now(),
      lastSeenAt: Date.now(),
      installIds: [installId],
      platform: user?.platform,
      signedOutFrom: user?.id,
    });
    res.json({ userId: fresh.id, token: await tokenFor(fresh.id), user: publicUser(fresh) });
  });

  return r;
}
