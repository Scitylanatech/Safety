import * as Haptics from 'expo-haptics';
import * as SMS from 'expo-sms';
import { Linking, Platform } from 'react-native';
import { startSos } from './api';
import { getFix, withAddress } from './location';
import { stationsForSos } from './police';
import type { T } from '@/i18n';
import type { Emergency } from './countries';
import { situationLabel } from './emergency';
import type { Contact, Gender, GeoPoint, Incident, Lang, Ride, Station, Watch } from './types';
import { mapsLink, uid, withTimeout } from './util';

/** The SOS text, in the user's language. Sent from the phone's own SMS app when our server can't be reached. */
export function buildSosText(
  t: T,
  name: string,
  location: GeoPoint | undefined,
  stations: Station[],
  emergency: Emergency,
  watch?: Watch,
) {
  const lines = [t('sms.sos', { name })];
  if (watch) lines.push(t('sms.watch', { situation: `${situationLabel(t, watch.situation)}${watch.note ? `: ${watch.note}` : ''}` }));
  if (location) lines.push(t('sms.location', { link: `${mapsLink(location)}${location.address ? ` (${location.address})` : ''}` }));
  if (stations.length) {
    lines.push(t('sms.police'));
    stations.forEach((s, i) => lines.push(`${i + 1}. ${s.name} ${s.distanceKm}km${s.phone ? ` ${s.phone}` : ''}`));
  } else if (location) {
    // No station found: a map search for police around them, so contacts can still find one.
    lines.push(t('sms.policeSearch', { link: `https://www.google.com/maps/search/police/@${location.lat.toFixed(6)},${location.lng.toFixed(6)},15z` }));
  }
  lines.push(t('sms.emergency', { number: [emergency.general, emergency.police].filter(Boolean).join(' / ') }));
  return lines.join('\n');
}

/** Opens the phone's own messaging app pre-filled. Used when our server cannot be reached. */
export async function openSmsComposer(phones: string[], body: string) {
  if (Platform.OS !== 'web' && (await SMS.isAvailableAsync())) {
    await SMS.sendSMSAsync(phones, body);
    return;
  }
  // iOS uses "&body=", Android and most browsers accept "?body=".
  const sep = Platform.OS === 'ios' || /iPhone|iPad/.test(globalThis.navigator?.userAgent ?? '') ? '&' : '?';
  await Linking.openURL(`sms:${phones.join(',')}${sep}body=${encodeURIComponent(body)}`);
}

/**
 * Raise the alarm as fast as possible: location -> police stations -> server texts contacts.
 * Every step has a timeout so a weak network or GPS can never stall the alert.
 */
export async function raiseSos(opts: {
  name: string;
  contacts: Contact[];
  ride?: Ride;
  /** Active safety watch, if any (ignored when on a ride). */
  watch?: Watch;
  gender?: Gender;
  t: T;
  lang: Lang;
  country?: string;
  emergency: Emergency;
  trigger: Incident['trigger'];
}): Promise<Incident> {
  const watch = opts.ride ? undefined : opts.watch;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});

  let location = await getFix({ fast: true, timeoutMs: 6000 });
  if (location) location = await withAddress(location);
  const stations = location ? await stationsForSos(location) : [];

  const incident: Incident = {
    id: uid(),
    startedAt: Date.now(),
    trigger: opts.trigger,
    context: opts.ride ? 'ride' : watch ? 'watch' : 'anytime',
    type: opts.ride ? 'one_chance' : undefined,
    typeSynced: opts.ride ? 'one_chance' : undefined,
    location,
    stations,
    contactsAlerted: 0,
    chunksSent: 0,
  };

  const res = await withTimeout(
    startSos({
      name: opts.name,
      gender: opts.gender,
      contacts: opts.contacts,
      location,
      stations,
      rideId: opts.ride?.serverId,
      watchId: watch?.serverId,
      lang: opts.lang,
      country: opts.country,
      emergency: { general: opts.emergency.general, police: opts.emergency.police },
    }),
    10000,
  );
  if (res) {
    return { ...incident, serverId: res.id, url: res.url, contactsAlerted: res.sent, nearbyAlerted: res.nearby || undefined };
  }

  // Fallback: no server. Let the user send the alert from their own SMS app.
  await openSmsComposer(
    opts.contacts.map((c) => c.phone),
    buildSosText(opts.t, opts.name, location, stations, opts.emergency, watch) +
      (opts.ride?.shareUrl ? `\n${opts.t('sms.carPhotos', { url: opts.ride.shareUrl })}` : ''),
  ).catch(() => {});
  return { ...incident, offline: true };
}
