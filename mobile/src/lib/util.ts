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

/** True when the transcript contains the code word/phrase as whole words. Used for TYPED code words (cancel, check in). */
export function containsCodeWord(transcript: string, codeWord: string) {
  const word = normalizeWords(codeWord);
  return word.trim().length >= 3 && normalizeWords(transcript).includes(word);
}

export const MAX_CODE_WORDS = 3;
export const codeWordCount = (codeWord: string) => normalizeWords(codeWord).trim().split(' ').filter(Boolean).length;
/** 1 to 3 words with at least 3 letters in all. */
export const codeWordValid = (codeWord: string) =>
  normalizeWords(codeWord).replace(/\s/g, '').length >= 3 && codeWordCount(codeWord) <= MAX_CODE_WORDS;

function editDistance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length];
}

/**
 * How many times a SPOKEN transcript contains the code phrase. Speech recognisers split and misspell words
 * ("pine apple", "uncle tunday"), so words are compared with spaces removed and a small spelling tolerance
 * that grows with the phrase's length (none for 4 letters or fewer).
 */
export function countCodeWord(transcript: string, codeWord: string) {
  const target = normalizeWords(codeWord).replace(/\s/g, '');
  if (target.length < 3) return 0;
  const tol = target.length <= 4 ? 0 : target.length <= 7 ? 1 : 2;
  const words = normalizeWords(transcript).trim().split(' ').filter(Boolean);
  const maxSpan = codeWordCount(codeWord) + 2;
  let count = 0;
  for (let i = 0; i < words.length; ) {
    let best = -1;
    let bestDist = tol + 1;
    let joined = '';
    for (let n = 1; n <= maxSpan && i + n <= words.length; n++) {
      joined += words[i + n - 1];
      if (joined.length > target.length + tol) break;
      const d = editDistance(joined, target);
      if (d < bestDist) (bestDist = d), (best = n);
    }
    if (best > 0) {
      count++;
      i += best;
    } else i++;
  }
  return count;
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
