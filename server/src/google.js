// Verify "Sign in with Google" ID tokens without extra dependencies:
// check the RS256 signature against Google's published keys, then the claims.
import crypto from 'node:crypto';

const CERTS_URL = process.env.GOOGLE_CERTS_URL || 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

/** OAuth client IDs whose tokens we accept (GOOGLE_CLIENT_ID, plus optional extras for iOS/Android). */
export const googleClientIds = () =>
  [process.env.GOOGLE_CLIENT_ID, ...(process.env.GOOGLE_EXTRA_CLIENT_IDS || '').split(',')].map((s) => s?.trim()).filter(Boolean);

let cache = { keys: [], expires: 0 };
async function googleKeys(force = false) {
  if (!force && Date.now() < cache.expires) return cache.keys;
  const res = await fetch(CERTS_URL, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Google keys ${res.status}`);
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1] || 3600);
  cache = { keys: (await res.json()).keys || [], expires: Date.now() + maxAge * 1000 };
  return cache.keys;
}

const decode = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

/** Returns the verified claims ({ sub, email, name, picture, ... }) or throws. */
export async function verifyGoogleIdToken(token) {
  const audiences = googleClientIds();
  if (!audiences.length) throw new Error('Google sign-in is not configured (GOOGLE_CLIENT_ID)');
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('Malformed token');
  const [h, p, sig] = parts;
  const header = decode(h);
  if (header.alg !== 'RS256') throw new Error('Unexpected token algorithm');

  // Google rotates keys; refetch once if the key id is new to us.
  let jwk = (await googleKeys()).find((k) => k.kid === header.kid);
  if (!jwk) jwk = (await googleKeys(true)).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('Unknown signing key');

  const valid = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${h}.${p}`),
    crypto.createPublicKey({ key: jwk, format: 'jwk' }),
    Buffer.from(sig, 'base64url'),
  );
  if (!valid) throw new Error('Bad signature');

  const claims = decode(p);
  const now = Math.floor(Date.now() / 1000);
  if (!ISSUERS.includes(claims.iss)) throw new Error('Wrong issuer');
  if (!audiences.includes(claims.aud)) throw new Error('Token is for a different app');
  if (!(claims.exp > now - 60)) throw new Error('Token expired');
  if (claims.iat && claims.iat > now + 300) throw new Error('Token issued in the future');
  if (!claims.sub || !claims.email || claims.email_verified !== true) throw new Error('Email not verified');
  return claims;
}
