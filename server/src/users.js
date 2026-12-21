// App users: anonymous registration per install (for counting), optional sign-in by emailed
// code (or Google),
// and a backup of name + SOS contacts for signed-in users. The code word is never stored.
import { cleanTz } from './smsText.js';
import express from 'express';
import crypto from 'node:crypto';
import * as db from './db.js';
import { googleClientIds, verifyGoogleIdToken } from './google.js';
import { codeEmail, sendEmail } from './mail.js';
import { cleanGender } from './emergency.js';
import { ensurePayCode, paymentInfo, planForApp, prices } from './plans.js';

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
export async function userFromToken(req) {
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
// Either sign-in method proves the person owns the address, so both land in the same account.
const findByEmail = (email) => db.all('users').find((u) => !u.mergedInto && (u.email === email || u.google?.email === email));
export const isSignedIn = (u) => !!(u.email || u.google);
const cleanPhone = (p) => (typeof p === 'string' && /^\+\d{8,15}$/.test(p.trim()) ? p.trim() : undefined);
const isEmail = (e) => typeof e === 'string' && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

const publicUser = (u) => ({
  id: u.id,
  plan: planForApp(u),
  prices: prices(),
  newsletter: !u.newsletterOff,
  email: u.email || u.google?.email,
  google: u.google ? { email: u.google.email, name: u.google.name, picture: u.google.picture } : undefined,
});

/**
 * What a sign-in on a new phone gets back: the saved backup, filled in with the name, gender and
 * phone the account was registered with, so "Log in" works even before a backup was saved.
 */
const backupFor = (u) => {
  const b = u.backup || {};
  const name = b.name || u.name || '';
  const phone = b.phone || u.phone;
  if (!name && !phone && !b.contacts?.length) return null;
  return { name, gender: b.gender || u.gender, phone, contacts: b.contacts || [], at: b.at || 0 };
};

/**
 * Attach this install to a signed-in account. If the person already has an account (e.g. a new
 * phone), fold this install into it; otherwise mark the install's own user as signed in.
 */
async function linkInstall(installId, existing, apply) {
  const current = findByInstall(installId);
  if (existing && current && current.id !== existing.id) {
    await db.update('users', current.id, (u) => {
      u.installIds = u.installIds.filter((i) => i !== installId);
      if (!u.installIds.length) u.mergedInto = existing.id;
    });
    // Paid on this phone before signing in: the plan follows the person to their account.
    if (current.plan && current.planUntil > Date.now() && !(existing.planUntil > current.planUntil)) {
      await db.update('users', existing.id, (u) => {
        u.plan = current.plan;
        u.planUntil = current.planUntil;
        u.payments = [...(u.payments || []), ...(current.payments || [])];
      });
    }
  }
  const target = existing || current;
  if (target) {
    return db.update('users', target.id, (u) => {
      u.installIds = [...new Set([...(u.installIds || []), installId])];
      u.lastSeenAt = Date.now();
      apply(u);
    });
  }
  const id = newId();
  const fresh = { id, createdAt: Date.now(), lastSeenAt: Date.now(), installIds: [installId] };
  ensurePayCode(fresh);
  apply(fresh);
  return db.put('users', id, fresh);
}

// ---------- email codes ----------
const CODE_TTL = 10 * 60_000;
const RESEND_AFTER = 60_000;
const MAX_ATTEMPTS = 5;
const MAX_SENDS_PER_HOUR = 5;
const codeKey = async (email) => (await sign(`email:${email}`)).slice(0, 32);
const codeHash = (email, code) => sign(`code:${email}:${code}`);

export function usersRouter(rateLimit) {
  const r = express.Router();

  r.get('/config', (_req, res) => res.json({ googleClientId: googleClientIds()[0] || null }));

  // Prices and how to pay, for the app's Plans screen.
  r.get('/plans', (_req, res) => res.json(paymentInfo()));

  // Called by the app on open. Creates the user on first launch, then just updates "last seen".
  r.post('/users/register', rateLimit(60, 60 * 60_000), async (req, res) => {
    const { installId, name, gender, platform, contactsCount, appVersion, tz, onboarded, installed, phone } = req.body || {};
    if (!isInstallId(installId)) return res.status(400).json({ error: 'installId required' });
    const fields = {
      name: clean(name, 60) || undefined,
      gender: cleanGender(gender),
      platform: PLATFORMS.includes(platform) ? platform : 'unknown',
      contactsCount: Math.max(0, Math.min(5, Number(contactsCount) || 0)),
      appVersion: clean(appVersion, 20) || undefined,
      tz: cleanTz(tz) || undefined, // for the morning email at the person's own 7 am
      lastSeenAt: Date.now(),
      phone: cleanPhone(phone), // the person's own number; required by the app since 2026-12-19
    };
    // Older app versions only registered once setup was done, so a missing flag means finished.
    const done = onboarded !== false;
    const track = (u) => {
      if (done) {
        u.setup = true;
        u.setupAt ??= Date.now();
      } else if (u.setup !== true) u.setup = false;
      if (installed === true) u.installedAt ??= Date.now(); // opened from the home-screen icon
    };
    let user = findByInstall(installId);
    if (user) {
      // Before setup the app has no name yet: keep any name already known.
      if (!fields.name) delete fields.name;
      if (!fields.phone) delete fields.phone;
      user = await db.update('users', user.id, (u) => void (Object.assign(u, fields), track(u), ensurePayCode(u)));
    } else {
      const id = newId();
      const fresh = { id, createdAt: Date.now(), installIds: [installId], ...fields };
      track(fresh);
      ensurePayCode(fresh);
      user = await db.put('users', id, fresh);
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

    const user = await linkInstall(installId, findByGoogle(google.sub) || findByEmail(google.email), (u) => {
      u.google = google;
      u.googleLinkedAt ??= Date.now();
    });
    res.json({ userId: user.id, token: await tokenFor(user.id), user: publicUser(user), backup: backupFor(user) });
  });

  // Step 1 of email sign-in: email a 6-digit code. The reply never says whether an account exists.
  r.post('/auth/email/start', rateLimit(10, 60 * 60_000), async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const { installId } = req.body || {};
    if (!isEmail(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!isInstallId(installId)) return res.status(400).json({ error: 'installId required' });

    const key = await codeKey(email);
    const prev = db.get('emailCodes', key);
    const sends = (prev?.sends || []).filter((t) => Date.now() - t < 60 * 60_000);
    const wait = prev ? prev.sentAt + RESEND_AFTER - Date.now() : 0;
    if (wait > 0) return res.status(429).json({ error: 'Please wait before requesting another code.', resendIn: Math.ceil(wait / 1000) });
    if (sends.length >= MAX_SENDS_PER_HOUR) return res.status(429).json({ error: 'Too many codes requested. Try again in an hour.' });

    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    try {
      await sendEmail({ to: email, ...codeEmail(code) });
    } catch (e) {
      console.error('[email] send failed:', e.message);
      return res.status(502).json({ error: "We couldn't send the email. Try again shortly." });
    }
    await db.put('emailCodes', key, {
      id: key,
      hash: await codeHash(email, code),
      installId, // the code only works on the device that asked for it
      createdAt: Date.now(),
      sentAt: Date.now(),
      expiresAt: Date.now() + CODE_TTL,
      attempts: 0,
      sends: [...sends, Date.now()],
    });
    res.json({ ok: true, resendIn: RESEND_AFTER / 1000, expiresIn: CODE_TTL / 1000 });
  });

  // Step 2: check the code, then sign this install in as that email.
  r.post('/auth/email/verify', rateLimit(30, 60 * 60_000), async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').replace(/\D/g, '');
    const { installId } = req.body || {};
    if (!isEmail(email) || !isInstallId(installId)) return res.status(400).json({ error: 'Invalid request' });

    const key = await codeKey(email);
    const rec = db.get('emailCodes', key);
    if (!rec || rec.installId !== installId || Date.now() > rec.expiresAt || !rec.hash) {
      return res.status(400).json({ error: 'This code has expired. Request a new one.' });
    }
    if (rec.attempts >= MAX_ATTEMPTS) {
      await db.update('emailCodes', key, (c) => void (c.hash = null));
      return res.status(429).json({ error: 'Too many wrong codes. Request a new one.' });
    }
    const expected = Buffer.from(rec.hash);
    const actual = Buffer.from(await codeHash(email, code));
    if (code.length !== 6 || actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
      const updated = await db.update('emailCodes', key, (c) => {
        c.attempts += 1;
        if (c.attempts >= MAX_ATTEMPTS) c.hash = null; // burn it
      });
      const left = MAX_ATTEMPTS - updated.attempts;
      return res.status(400).json({ error: left > 0 ? `Wrong code. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong codes. Request a new one.', attemptsLeft: left });
    }

    // Single use: burn the code but keep the send history for the hourly limit.
    await db.update('emailCodes', key, (c) => {
      c.hash = null;
      c.expiresAt = 0;
    });
    const user = await linkInstall(installId, findByEmail(email), (u) => {
      u.email = email;
      u.emailVerifiedAt ??= Date.now();
    });
    res.json({ userId: user.id, token: await tokenFor(user.id), user: publicUser(user), backup: backupFor(user) });
  });

  // Morning prayer email on/off.
  r.put('/users/newsletter', rateLimit(60, 60 * 60_000), async (req, res) => {
    const user = await userFromToken(req);
    if (!user) return res.status(401).json({ error: 'Not registered' });
    const on = req.body?.on !== false;
    await db.update('users', user.id, (u) => void (on ? delete u.newsletterOff : (u.newsletterOff = true)));
    res.json({ newsletter: on });
  });

  // Back up name + SOS contacts (signed-in users only).
  r.put('/users/backup', rateLimit(120, 60 * 60_000), async (req, res) => {
    const user = await userFromToken(req);
    if (!user) return res.status(401).json({ error: 'Not signed in' });
    if (!isSignedIn(user)) return res.status(403).json({ error: 'Verify your email to back up' });
    const contacts = (Array.isArray(req.body?.contacts) ? req.body.contacts : [])
      .slice(0, 5)
      .map((c) => ({
        name: clean(c?.name, 60),
        phone: clean(c?.phone, 20),
        email: isEmail(String(c?.email || '').trim().toLowerCase()) ? String(c.email).trim().toLowerCase() : undefined,
        relation: clean(c?.relation, 40) || undefined,
      }))
      .filter((c) => c.name && /^\+?\d{10,15}$/.test(c.phone));
    await db.update('users', user.id, (u) => {
      u.backup = { name: clean(req.body?.name, 60), gender: cleanGender(req.body?.gender), phone: cleanPhone(req.body?.phone), contacts, at: Date.now() };
      if (u.backup.phone) u.phone = u.backup.phone;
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
