import { Platform } from 'react-native';
import { appendMedia } from './media';
import { getLang } from '@/i18n/locale';
import { recordingExt } from './recording';
import type { Backup, Contact, EmergencyType, Gender, GeoPoint, GoogleProfile, Lang, PlanInfo, Report, Ride, Station, Watch, WatchPhoto } from './types';

// On the web, an empty value means "same address the app was loaded from" (the server hosts the app).
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || (Platform.OS === 'web' ? '' : 'http://localhost:4000')).replace(/\/$/, '');

// The signed-in/registered user, attached to SOS alerts, rides and (non-anonymous) reports.
let apiUserId: string | undefined;
export const setApiUser = (id: string | undefined) => {
  apiUserId = id;
};

async function request<T>(path: string, init: RequestInit, timeoutMs = 15000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(API_URL + path, { ...init, signal: ctrl.signal });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(body.error || `Server error ${res.status}`), { status: res.status, body });
    return body as T;
  } finally {
    clearTimeout(timer);
  }
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const photoName = (i: number) => `photo-${i}.jpg`;

/** The phone's time zone, so times in alert texts are the user's local time. */
const timeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
};

export async function uploadRide(ride: Ride, name: string, contacts: Contact[], notify: boolean) {
  const form = new FormData();
  form.append(
    'meta',
    JSON.stringify({
      name,
      plate: ride.plate,
      notes: ride.notes,
      location: ride.startLocation,
      notify,
      lang: getLang(),
      tz: timeZone(),
      userId: apiUserId,
      contacts: notify ? contacts.map((c) => ({ phone: c.phone, email: c.email })) : [],
      photos: ride.photos.map((p) => ({ label: p.label, takenAt: p.takenAt, location: p.location })),
    }),
  );
  for (const [i, p] of ride.photos.entries()) await appendMedia(form, 'photos', p.uri, photoName(i), 'image/jpeg');
  return request<{ id: string; url: string; notified: number }>('/api/rides', { method: 'POST', body: form }, 60000);
}

export function startSos(payload: {
  name: string;
  contacts: Contact[];
  location?: GeoPoint;
  stations: Station[];
  rideId?: string;
  watchId?: string;
  gender?: Gender;
  lang?: Lang;
  country?: string;
  emergency?: { general: string; police?: string };
}) {
  return request<{ id: string; url: string; sent: number; texted?: number; emailed?: number; nearby?: number }>(
    '/api/sos',
    json({ ...payload, tz: timeZone(), userId: apiUserId, contacts: payload.contacts.map((c) => ({ name: c.name, phone: c.phone, email: c.email, relation: c.relation })) }),
    10000,
  );
}

/** Uploads one SOS clip: sound only, or video with sound when `video` is given. */
export async function uploadAudioChunk(incidentId: string, uri: string, index: number, location?: GeoPoint, video?: { ext: string; mime: string }) {
  const form = new FormData();
  if (video) {
    await appendMedia(form, 'audio', uri, `chunk-${index}.${video.ext}`, video.mime);
    form.append('kind', 'video');
  } else await appendMedia(form, 'audio', uri, `chunk-${index}.${recordingExt()}`, recordingExt() === 'webm' ? 'audio/webm' : 'audio/mp4');
  if (location) form.append('location', JSON.stringify(location));
  return request<{ ok: true }>(`/api/sos/${incidentId}/audio`, { method: 'POST', body: form }, 60000);
}

export const sendLocation = (incidentId: string, loc: GeoPoint) => request(`/api/sos/${incidentId}/location`, json(loc), 10000);
export const sendRideLocation = (rideId: string, loc: GeoPoint) => request(`/api/rides/${rideId}/location`, json(loc), 10000);
export const sendWatchLocation = (watchId: string, loc: GeoPoint) => request(`/api/watch/${watchId}/location`, json(loc), 10000);
/** Tell the server the ride is over, so the contacts' page says they arrived and stops the live map. */
export const endRideOnServer = (rideId: string) => request(`/api/rides/${rideId}/end`, json({}), 10000);

export const resolveSos = (incidentId: string) => request(`/api/sos/${incidentId}/resolve`, json({}));

// ---------- plate reading ----------
/** Ask the server to read the number plate in a photo (free OCR). Null if it couldn't. */
export async function readPlateFromPhoto(uri: string): Promise<{ plate: string; confidence: 'high' | 'medium' | 'low' } | null> {
  const form = new FormData();
  await appendMedia(form, 'photo', uri, 'plate.jpg', 'image/jpeg');
  const r = await request<{ plate: string | null; confidence?: 'high' | 'medium' | 'low' }>('/api/plate', { method: 'POST', body: form }, 30000);
  return r.plate ? { plate: r.plate, confidence: r.confidence ?? 'low' } : null;
}

// ---------- help people near me ----------
export type NearbyState = { on: boolean; push?: boolean; email?: boolean; km?: number };
export const getNearbyKey = () => request<{ publicKey: string; km: number }>('/api/nearby/key', { method: 'GET' });
export const setNearby = (token: string, body: { on: boolean; lat?: number; lng?: number; lang?: Lang; subscription?: unknown }) =>
  request<NearbyState>('/api/nearby', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

// ---------- hotspot map (Silver and Gold) ----------
export type HotspotCell = { lat: number; lng: number; sos: number; reports: number; total: number; last24h: number; lastAt: number; top: { name: string; count: number }[]; km?: number };
export type Hotspots = { days: number; cells: HotspotCell[]; near: HotspotCell[] | null; nearKm: number; updatedAt: number };
export const getHotspots = (token: string, days: number, at?: { lat: number; lng: number }) =>
  request<Hotspots>(`/api/hotspots?days=${days}${at ? `&lat=${at.lat.toFixed(4)}&lng=${at.lng.toFixed(4)}` : ''}`, { method: 'GET', headers: { Authorization: `Bearer ${token}` } });

// ---------- brain break ----------
/** Sends a game or quiz idea to the SafeNg team (shown in admin → Game ideas). */
export const suggestGame = (text: string, name?: string) =>
  request<{ ok: true }>('/api/game-ideas', json({ text, name, userId: apiUserId, lang: getLang() }));

// ---------- donations & morning email ----------
export type DonateInfo = { bank: string; accountNumber: string; accountName: string; swift: string; usdAccount?: string; whatsapp?: string; email?: string };
export const getDonateInfo = () => request<DonateInfo>('/api/donate', { method: 'GET' });
export const setNewsletter = (token: string, on: boolean) =>
  request<{ newsletter: boolean }>('/api/users/newsletter', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ on }) });

// ---------- test SOS ----------
export type SosTestInfo = { left: number; max: number; nextAt: number | null };
export type SosTestResult = SosTestInfo & { sent: number; texted: number; emailed: number; self?: boolean; message: string };

export const getSosTest = () =>
  apiUserId ? request<SosTestInfo>(`/api/sos/test?userId=${encodeURIComponent(apiUserId)}`, { method: 'GET' }) : Promise.reject(new Error('not_registered'));

export const sendSosTest = (payload: { name: string; contacts: Contact[]; lang?: Lang; country?: string }) =>
  request<SosTestResult>(
    '/api/sos/test',
    json({
      name: payload.name,
      lang: payload.lang,
      country: payload.country,
      tz: timeZone(),
      userId: apiUserId,
      contacts: payload.contacts.map((c) => ({ name: c.name, phone: c.phone, email: c.email })),
    }),
    20000,
  );

export const setSosType = (incidentId: string, type: EmergencyType) => request(`/api/sos/${incidentId}/type`, json({ type }));

// ---------- safety watch ----------
export const startWatchOnServer = (
  w: Watch,
  opts: { name: string; gender?: Gender; contacts: Contact[]; notify: boolean; location?: GeoPoint; lang?: Lang; country?: string; emergency?: { general: string; police?: string } },
) =>
  request<{ id: string; notified: number; deadline: number | null }>(
    '/api/watch',
    json({
      name: opts.name,
      gender: opts.gender,
      userId: apiUserId,
      contacts: opts.contacts.map((c) => ({ name: c.name, phone: c.phone, email: c.email, relation: c.relation })),
      situation: w.situation,
      note: w.note,
      deadline: w.deadline,
      notify: opts.notify,
      location: opts.location,
      lang: opts.lang,
      country: opts.country,
      emergency: opts.emergency,
      tz: timeZone(),
    }),
    12000,
  );

export const checkInWatch = (serverId: string, deadline: number | undefined, location?: GeoPoint) =>
  request<{ ok: true; deadline: number | null }>(`/api/watch/${serverId}/checkin`, json({ deadline, location }), 12000);

/** Save watch photos on the server, so contacts see them if an alert goes out (and they survive if the phone is taken). */
export async function uploadWatchPhotos(serverId: string, photos: WatchPhoto[]) {
  const form = new FormData();
  form.append('meta', JSON.stringify({ photos: photos.map((p) => ({ kind: p.kind, caption: p.caption, takenAt: p.takenAt, location: p.location })) }));
  for (const [i, p] of photos.entries()) await appendMedia(form, 'photos', p.uri, photoName(i), 'image/jpeg');
  return request<{ ok: true; saved: number; total: number; max: number }>(`/api/watch/${serverId}/photos`, { method: 'POST', body: form }, 60000);
}

export const endWatchOnServer = (serverId: string) => request(`/api/watch/${serverId}/end`, json({}), 12000);

export async function submitReport(r: Report, name: string) {
  const form = new FormData();
  form.append(
    'meta',
    JSON.stringify({
      category: r.category,
      description: r.description,
      location: r.location,
      occurredAt: r.occurredAt,
      anonymous: r.anonymous,
      name: r.anonymous ? undefined : name,
      userId: r.anonymous ? undefined : apiUserId,
    }),
  );
  for (const [i, uri] of r.photos.entries()) await appendMedia(form, 'photos', uri, photoName(i), 'image/jpeg');
  if (r.audio) {
    await appendMedia(form, 'audio', r.audio, `audio.${recordingExt()}`, recordingExt() === 'webm' ? 'audio/webm' : 'audio/mp4');
  }
  return request<{ id: string }>('/api/reports', { method: 'POST', body: form }, 60000);
}

// ---------- app users & Google sign-in ----------
/** Monthly prices in naira, the yearly discount (%) and the yearly prices, as an admin set them. */
export type Prices = { silver: number; gold: number; yearlyDiscount?: number; yearly?: { silver: number; gold: number } };
type UserResponse = { userId: string; token: string; user: { id: string; email?: string; google?: GoogleProfile; plan?: PlanInfo; newsletter?: boolean; prices?: Prices } };
/** The account fields to store from a register / sign-in / sign-out answer. */
export const accountFrom = (r: UserResponse) => ({ userId: r.userId, token: r.token, email: r.user.email, google: r.user.google, plan: r.user.plan, newsletter: r.user.newsletter, ...(r.user.prices ? { prices: r.user.prices } : {}) });

export type PaymentInfo = {
  prices: Prices;
  currency: string;
  bank: { bank: string; accountName: string; accountNumber: string } | null;
  whatsapp: string | null;
  email: string;
};
export const getPaymentInfo = () => request<PaymentInfo>('/api/plans', { method: 'GET' }, 8000);
export type SignInResult = UserResponse & { backup: Backup | null };

export const getConfig = () => request<{ googleClientId: string | null }>('/api/config', { method: 'GET' }, 8000);

export const registerUser = (body: { installId: string; name: string; gender?: Gender; platform: string; contactsCount: number; appVersion?: string; onboarded?: boolean; installed?: boolean; phone?: string }) =>
  request<UserResponse>('/api/users/register', json({ ...body, tz: timeZone() }), 10000);

export const startEmailSignIn = (email: string, installId: string) =>
  request<{ ok: true; resendIn: number; expiresIn: number }>('/api/auth/email/start', json({ email, installId }), 20000);

export const verifyEmailCode = (email: string, code: string, installId: string) =>
  request<SignInResult>('/api/auth/email/verify', json({ email, code, installId }), 15000);

export const signInWithGoogle = (credential: string, installId: string) =>
  request<SignInResult>('/api/auth/google', json({ credential, installId }), 15000);

export const signOutGoogle = (installId: string, token?: string) =>
  request<UserResponse>('/api/auth/signout', { ...json({ installId }), headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) } });

export const saveBackup = (token: string, body: { name: string; gender?: Gender; phone?: string; contacts: Contact[] }) =>
  request<{ ok: true; at: number }>('/api/users/backup', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: body.name, gender: body.gender, phone: body.phone, contacts: body.contacts.map(({ name, phone, email, relation }) => ({ name, phone, email, relation })) }),
  });

// ---------- your own app icon (web, discreet mode) ----------
/** Turn a photo into a home-screen icon; the server crops it square. Returns the icon's id and name. */
export function uploadIcon(photo: Blob, name: string) {
  const form = new FormData();
  form.append('name', name);
  form.append('photo', photo, 'icon.jpg');
  return request<{ id: string; name: string }>('/api/icons', { method: 'POST', body: form }, 60000);
}
