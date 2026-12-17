// Monthly plans. Payment is manual for now: people pay by bank transfer quoting their payment code,
// and an admin records the payment in the admin pages, which sets the plan and how long it lasts.
import crypto from 'node:crypto';
import * as db from './db.js';

export const PLANS = {
  free: { name: 'Free', price: 0 },
  silver: { name: 'Silver', price: 2000 },
  gold: { name: 'Gold', price: 5000 },
};
export const PLAN_KEYS = Object.keys(PLANS);
const RANK = { free: 0, silver: 1, gold: 2 };

/** Gold covers the owner plus this many family members. */
export const FAMILY_EXTRA = 3;
export const DAY = 24 * 60 * 60_000;
/** A paid month is counted as 31 days so a payment never runs out a day early. */
export const MONTH = 31 * DAY;

/** Check-in timers shorter than this need a paid plan (5 and 10 minutes are paid; 30 min and up are free). */
export const SHORT_CHECKIN_MS = 30 * 60_000;
export const contactLimit = (plan) => (plan === 'free' ? 3 : 5);

const ownPlan = (u, now) => (u?.plan && u.plan !== 'free' && u.planUntil > now ? u.plan : 'free');

/**
 * The plan a user has right now: their own, or Gold through a family member who pays for it.
 * Returns { plan, until, via } where via is the paying user's id for family cover.
 */
export function planOf(user, now = Date.now()) {
  if (!user) return { plan: 'free' };
  const own = ownPlan(user, now);
  let best = { plan: own, until: own === 'free' ? undefined : user.planUntil };
  if (user.familyOf) {
    const owner = db.get('users', user.familyOf);
    if (owner && ownPlan(owner, now) === 'gold' && RANK.gold > RANK[best.plan]) best = { plan: 'gold', until: owner.planUntil, via: owner.id };
  }
  return best;
}
export const isPaid = (user) => planOf(user).plan !== 'free';

// Payment codes: short, easy to read out and type on a bank app (no 0/O or 1/I).
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newPayCode() {
  const bytes = crypto.randomBytes(6);
  return 'SG' + [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
}
/** Gives the user a unique payment code if they don't have one yet (changes `u` in place). */
export function ensurePayCode(u) {
  if (u.payCode) return;
  const taken = new Set(db.all('users').map((x) => x.payCode).filter(Boolean));
  let code;
  do code = newPayCode();
  while (taken.has(code));
  u.payCode = code;
}
export const findByPayCode = (code) =>
  db.all('users').find((u) => !u.mergedInto && u.payCode && u.payCode === String(code || '').trim().toUpperCase());

/** What the app needs to know about the plan. */
export function planForApp(u) {
  const p = planOf(u);
  return { plan: p.plan, until: p.until ?? null, family: !!p.via, payCode: u?.payCode ?? null };
}

/** Bank transfer details for the "How to pay" screen, from the server's environment (unset = contact us). */
export function paymentInfo() {
  const bank = process.env.PAY_BANK_NAME;
  const account = process.env.PAY_ACCOUNT_NUMBER;
  return {
    prices: { silver: PLANS.silver.price, gold: PLANS.gold.price },
    currency: 'NGN',
    bank: bank && account ? { bank, accountName: process.env.PAY_ACCOUNT_NAME || 'Scitylana Limited', accountNumber: account } : null,
    whatsapp: process.env.PAY_WHATSAPP || null,
    email: process.env.CONTACT_EMAIL || 'info@scitylanalimited.com',
  };
}
