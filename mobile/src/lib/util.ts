import { LOCALES, getLang } from '@/i18n/locale';
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Resolve to undefined instead of hanging forever: an SOS must never wait on a slow call. */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | undefined> {
  return Promise.race([p.catch(() => undefined), sleep(ms).then(() => undefined)]);
}

/** Accepts Nigerian local (0803…), +234/234 forms, or any +international number. */
export function normalizePhone(input: string): string | null {
  const p = input.replace(/[\s()-]/g, '');
  if (/^0[789][01]\d{8}$/.test(p)) return '+234' + p.slice(1);
  if (/^234[789][01]\d{8}$/.test(p)) return '+' + p;
  if (/^\+\d{10,15}$/.test(p)) return p;
  return null;
}

export function formatTime(t: number) {
  const opts = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } as const;
  try {
    return new Date(t).toLocaleString(LOCALES[getLang()], opts);
  } catch {
    return new Date(t).toLocaleString('en-GB', opts);
  }
}

export function formatDuration(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const normalizeWords = (s: string) =>
  ` ${s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()} `;

/** True when the transcript contains the code word/phrase as whole words. */
export function containsCodeWord(transcript: string, codeWord: string) {
  const word = normalizeWords(codeWord);
  return word.trim().length >= 3 && normalizeWords(transcript).includes(word);
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const mapsLink = (p: { lat: number; lng: number }) => `https://maps.google.com/?q=${p.lat},${p.lng}`;
