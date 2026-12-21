// Safeng logo pieces shared by the admin dashboard, contact pages and emails.
// Source artwork lives in /brand; PNGs are served from server/public/brand at /brand.

export const MINT = '#3EE6B5';
export const NAVY = '#0B1220';

/** The shield mark as inline SVG (mint shield, navy S). */
export const markSvg = (size = 28) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 96 96" fill="none" aria-hidden="true">` +
  `<path d="M48 6 L82 18 V46 C82 68 66 83 48 90 C30 83 14 68 14 46 V18 Z" fill="${MINT}"/>` +
  `<path d="M63 33 C62 27 56 25 48 25 C40 25 34 28.5 34 35 C34 41.5 40 43.5 48 45.5 C56 47.5 62 50 62 57 C62 63.5 56 67 48 67 C40 67 34.5 64 33 58" stroke="${NAVY}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<circle cx="63" cy="33" r="5" fill="${NAVY}"/><circle cx="33" cy="58" r="5" fill="${NAVY}"/></svg>`;

export const iconLinks = `<link rel="icon" type="image/png" sizes="192x192" href="/brand/icon-192.png">
<link rel="icon" type="image/png" sizes="64x64" href="/brand/favicon.png">
<link rel="apple-touch-icon" href="/brand/apple-touch-icon.png">`;

// The public address, if configured. Emails only embed the logo from here, never from a
// request's Host header, which the requester controls.
export const PUBLIC_BASE = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '');
