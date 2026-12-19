// Admin accounts, roles, sessions and the audit log.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import * as db from './db.js';

const scrypt = promisify(crypto.scrypt);

export const ROLES = { viewer: 1, responder: 2, admin: 3, super: 4 };
export const ROLE_LABELS = { viewer: 'Viewer', responder: 'Responder', admin: 'Admin', super: 'Super admin' };
export const ROLE_HELP = {
  viewer: 'Read-only. Phone numbers are partly hidden.',
  responder: 'Can add notes, update report status, close SOS incidents and export CSV.',
  admin: 'Everything, plus managing admin accounts and viewing the activity log. Cannot delete anyone.',
  super: 'Everything an Admin can do, plus deleting app users and admin accounts, and managing other Super admins.',
};
export const MIN_PASSWORD = 10;

const COOKIE = 'safeng_admin';
const SESSION_MS = 12 * 60 * 60_000;
// "Remember me": a longer session. Still ends at once if the admin is disabled, their role
// changes or their password is reset (sessionVersion).
const REMEMBER_MS = 30 * 24 * 60 * 60_000;

export const can = (user, role) => !!user && ROLES[user.role] >= ROLES[role];
export const normEmail = (e) => String(e || '').trim().toLowerCase();

// ---------- passwords ----------
export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(String(pw), salt, 64);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function verifyPassword(pw, stored) {
  const [, saltB64, hashB64] = String(stored || '').split('$');
  if (!saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = await scrypt(String(pw), Buffer.from(saltB64, 'base64'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

// A dummy hash so a login for an unknown email takes as long as a real one.
const DUMMY_HASH = hashPassword(crypto.randomBytes(12).toString('hex'));
export async function burnTime(pw) {
  await verifyPassword(pw, await DUMMY_HASH);
}

/** Readable temporary password, e.g. "Kp7m-Qx2r-Tb9w". No look-alike characters. */
export function generatePassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(12);
  const s = [...bytes].map((b) => chars[b % chars.length]).join('');
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

export function passwordProblem(pw) {
  if (String(pw).length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  return null;
}

// ---------- accounts ----------
export const listAdmins = () => db.all('admins');
export const findAdminByEmail = (email) => listAdmins().find((a) => a.email === normEmail(email));
export const activeAdminCount = () => listAdmins().filter((a) => a.role === 'super' && !a.disabled).length;

export async function createAdmin({ email, name, role, password, mustChangePassword = true }) {
  const id = crypto.randomBytes(9).toString('base64url');
  return db.put('admins', id, {
    id,
    email: normEmail(email),
    name: String(name || '').trim().slice(0, 60) || normEmail(email),
    role: ROLES[role] ? role : 'viewer',
    passwordHash: await hashPassword(password),
    mustChangePassword,
    disabled: false,
    // Bumped whenever access changes, which invalidates that user's existing sessions.
    sessionVersion: 1,
    createdAt: Date.now(),
  });
}

/**
 * First run: if there are no accounts yet, create an Admin from ADMIN_EMAIL / ADMIN_PASSWORD.
 * (Also re-creates it if the data store was wiped, e.g. on a free host without a disk.)
 */
export async function ensureBootstrapAdmin() {
  const password = process.env.ADMIN_PASSWORD || '';
  const email = normEmail(process.env.ADMIN_EMAIL || 'admin@safeng.local');
  if (!listAdmins().length && password.length >= MIN_PASSWORD) {
    await createAdmin({ email, name: 'Owner', role: 'super', password, mustChangePassword: false });
    console.log(`[admin] Created first admin account: ${email}`);
    return;
  }
  // There must always be a Super admin (the only role that can delete). Before the role existed,
  // the owner was an Admin: promote the ADMIN_EMAIL account, or else the longest-standing Admin.
  const admins = listAdmins();
  if (admins.some((a) => a.role === 'super' && !a.disabled)) return;
  const pick =
    admins.find((a) => a.email === email && !a.disabled) ||
    admins.filter((a) => a.role === 'admin' && !a.disabled).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))[0];
  if (!pick) return;
  await db.update('admins', pick.id, (a) => void (a.role = 'super'));
  console.log(`[admin] ${pick.email} is now the Super admin`);
}

// ---------- sessions ----------
async function secret() {
  if (process.env.ADMIN_SESSION_SECRET) return process.env.ADMIN_SESSION_SECRET;
  let s = db.get('meta', 'sessionSecret');
  if (!s) s = await db.put('meta', 'sessionSecret', { value: crypto.randomBytes(32).toString('hex') });
  return s.value;
}
const sign = async (v) => crypto.createHmac('sha256', await secret()).update(v).digest('base64url');

function cookies(req) {
  return Object.fromEntries(
    (req.headers.cookie || '')
      .split(';')
      .map((c) => c.trim().split('='))
      .filter(([k, v]) => k && v)
      .map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]),
  );
}

function writeCookie(req, res, value, maxAgeMs) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE}=${value}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${Math.max(0, Math.floor(maxAgeMs / 1000))}${req.secure ? '; Secure' : ''}`,
  );
}

export async function startSession(req, res, user, { remember = false } = {}) {
  const ms = remember ? REMEMBER_MS : SESSION_MS;
  const payload = `${user.id}.${user.sessionVersion}.${Date.now() + ms}`;
  writeCookie(req, res, `${payload}.${await sign(payload)}`, ms);
}

/** Whether the current session was started with "Remember me" (it outlasts a normal session). */
export function sessionRemembered(req) {
  const exp = Number((cookies(req)[COOKIE] || '').split('.')[2]);
  return exp - Date.now() > SESSION_MS;
}

export function endSession(req, res) {
  writeCookie(req, res, '', 0);
}

/** The logged-in, enabled admin for this request, or null. */
export async function sessionUser(req) {
  const parts = (cookies(req)[COOKIE] || '').split('.');
  if (parts.length !== 4) return null;
  const [id, version, exp, sig] = parts;
  const expected = await sign(`${id}.${version}.${exp}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (Number(exp) < Date.now()) return null;
  const user = db.get('admins', id);
  if (!user || user.disabled || String(user.sessionVersion) !== version) return null;
  return user;
}

// ---------- audit log ----------
const MAX_AUDIT = 5000;
export async function audit(user, action, target = '', detail = '') {
  const id = crypto.randomBytes(9).toString('base64url');
  await db.put('audit', id, {
    id,
    createdAt: Date.now(),
    actorId: user?.id,
    actor: user ? `${user.name} <${user.email}>` : 'anonymous',
    action,
    target: String(target).slice(0, 200),
    detail: String(detail).slice(0, 300),
  });
  const rows = db.all('audit');
  if (rows.length > MAX_AUDIT) await db.removeMany('audit', rows.slice(MAX_AUDIT).map((r) => r.id));
}
