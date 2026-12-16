import { uploadRide } from './api';
import type { Contact, Ride } from './types';

/** Upload ride photos to the server so they survive even if the phone is taken. */
export async function syncRide(
  ride: Ride,
  name: string,
  contacts: Contact[],
  notify: boolean,
  updateRide: (patch: Partial<Ride>, rideId?: string) => void,
) {
  updateRide({ uploadError: undefined }, ride.id);
  try {
    const res = await uploadRide(ride, name, contacts, notify);
    updateRide({ serverId: res.id, shareUrl: res.url, uploadError: undefined }, ride.id);
    return res;
  } catch (e) {
    updateRide({ uploadError: e instanceof Error ? e.message : 'Upload failed' }, ride.id);
  }
}
