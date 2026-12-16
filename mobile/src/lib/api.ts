import { Platform } from 'react-native';
import { appendMedia } from './media';
import type { Contact, GeoPoint, Report, Ride, Station } from './types';

// On the web, an empty value means "same address the app was loaded from" (the server hosts the app).
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || (Platform.OS === 'web' ? '' : 'http://localhost:4000')).replace(/\/$/, '');

async function request<T>(path: string, init: RequestInit, timeoutMs = 15000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(API_URL + path, { ...init, signal: ctrl.signal });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `Server error ${res.status}`);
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
      contacts: notify ? contacts.map((c) => ({ phone: c.phone })) : [],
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
}) {
  return request<{ id: string; url: string; sent: number }>(
    '/api/sos',
    json({ ...payload, contacts: payload.contacts.map((c) => ({ name: c.name, phone: c.phone })) }),
    10000,
  );
}

export async function uploadAudioChunk(incidentId: string, uri: string, index: number, location?: GeoPoint) {
  const form = new FormData();
  const web = Platform.OS === 'web';
  await appendMedia(form, 'audio', uri, `chunk-${index}.${web ? 'webm' : 'm4a'}`, web ? 'audio/webm' : 'audio/mp4');
  if (location) form.append('location', JSON.stringify(location));
  return request<{ ok: true }>(`/api/sos/${incidentId}/audio`, { method: 'POST', body: form }, 60000);
}

export const sendLocation = (incidentId: string, loc: GeoPoint) => request(`/api/sos/${incidentId}/location`, json(loc));

export const resolveSos = (incidentId: string) => request(`/api/sos/${incidentId}/resolve`, json({}));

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
    }),
  );
  for (const [i, uri] of r.photos.entries()) await appendMedia(form, 'photos', uri, photoName(i), 'image/jpeg');
  if (r.audio) {
    const web = Platform.OS === 'web';
    await appendMedia(form, 'audio', r.audio, web ? 'audio.webm' : 'audio.m4a', web ? 'audio/webm' : 'audio/mp4');
  }
  return request<{ id: string }>('/api/reports', { method: 'POST', body: form }, 60000);
}
