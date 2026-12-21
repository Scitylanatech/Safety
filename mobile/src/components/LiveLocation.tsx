import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { sendLocation, sendRideLocation, sendWatchLocation } from '@/lib/api';
import { ensureLocationPermission } from '@/lib/location';
import type { GeoPoint } from '@/lib/types';
import { useApp } from '@/state/AppStore';

type Target = { kind: 'sos' | 'ride' | 'watch'; id: string };

/** Metres between two points. */
const metres = (a: GeoPoint, b: GeoPoint) => {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

// How often to send: on the move, at most every MIN_GAP; standing still, a heartbeat every BEAT so the
// contacts' page keeps saying "live". An SOS is tighter than a ride or a watch.
const TIMING = {
  sos: { minGap: 4_000, beat: 20_000, accuracy: Location.Accuracy.Highest },
  ride: { minGap: 8_000, beat: 45_000, accuracy: Location.Accuracy.High },
  watch: { minGap: 10_000, beat: 45_000, accuracy: Location.Accuracy.Balanced },
};
const MOVED_M = 20;

/**
 * Live location, no UI. While an SOS is open, a shared ride is under way or a safety watch is on, the
 * phone's position goes to the server as it moves, and the contacts' page shows it on a live map. An SOS
 * wins over a ride, and a ride over a watch. Works while SafeNg is open (on the web, browsers stop
 * location in the background; the contacts' page then says it is no longer updating).
 */
export function LiveLocation() {
  const { incident, ride, watch } = useApp();
  const target: Target | undefined =
    incident && !incident.resolvedAt && incident.serverId
      ? { kind: 'sos', id: incident.serverId }
      : ride && !ride.endedAt && ride.serverId
        ? { kind: 'ride', id: ride.serverId }
        : watch && !watch.endedAt && watch.serverId
          ? { kind: 'watch', id: watch.serverId }
          : undefined;
  const key = target ? `${target.kind}:${target.id}` : '';
  // The server said this ride or watch is over (ended on another device, or before a server move).
  const gone = useRef(new Set<string>());
  // Back on screen after being in the background: phones (iPhones especially) can quietly stop the
  // location feed meanwhile, so start it again and send a fresh position straight away.
  const [wake, setWake] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setWake((n) => n + 1));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!target || gone.current.has(key)) return;
    const { minGap, beat, accuracy } = TIMING[target.kind];
    let stopped = false;
    let sub: Location.LocationSubscription | undefined;
    let latest: GeoPoint | undefined;
    let sent: { p: GeoPoint; at: number } | undefined;
    let busy = false;

    const send = async (p: GeoPoint) => {
      if (busy || stopped) return;
      busy = true;
      try {
        const post = target.kind === 'sos' ? sendLocation : target.kind === 'ride' ? sendRideLocation : sendWatchLocation;
        await post(target.id, p);
        sent = { p, at: Date.now() };
      } catch (e) {
        if ((e as { status?: number }).status === 404) {
          gone.current.add(key);
          stop();
        }
        // Otherwise offline for a moment: the next fix or heartbeat tries again.
      } finally {
        busy = false;
      }
    };

    // Send when it moved far enough (no more often than minGap), or as a heartbeat when it hasn't.
    const due = () => {
      if (!latest) return false;
      const since = sent ? Date.now() - sent.at : Infinity;
      return !sent || since >= beat || (since >= minGap && metres(sent.p, latest) >= MOVED_M);
    };
    const onFix = (l: Location.LocationObject) => {
      latest = { lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy ?? undefined, at: l.timestamp || Date.now() };
      if (due()) send(latest);
    };

    // watchPosition only fires when the phone moves. This catches a move that came too soon after the
    // last send (and then stopped), and keeps the page "live" while standing still.
    const timer = setInterval(() => {
      if (due()) send(latest!);
    }, 2_000);

    function stop() {
      stopped = true;
      clearInterval(timer);
      sub?.remove();
    }

    ensureLocationPermission()
      .then((ok) => (ok && !stopped ? Location.watchPositionAsync({ accuracy, timeInterval: minGap, distanceInterval: 10 }, onFix) : undefined))
      .then((s) => {
        if (stopped) s?.remove();
        else sub = s;
      })
      .catch(() => {});
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, wake]);

  return null;
}
