import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { countCodeWord } from '@/lib/util';

// Loaded defensively: the native module is absent in Expo Go, and we never want a missing
// optional feature to crash a safety app.
type SpeechModule = typeof import('expo-speech-recognition')['ExpoSpeechRecognitionModule'];
let Speech: SpeechModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Speech = require('expo-speech-recognition').ExpoSpeechRecognitionModule as SpeechModule;
} catch {
  Speech = null;
}

export type ListenerStatus = 'off' | 'starting' | 'listening' | 'unavailable' | 'denied';

/** Repeats must all be said within this time. */
const REPEAT_WINDOW_MS = 30_000;

// Regional English the recognisers know, so Nigerian (etc.) accents are understood better than with en-US.
const GOOGLE_EN = ['NG', 'GH', 'KE', 'ZA', 'TZ', 'UG', 'GB', 'AU', 'IN', 'CA', 'IE', 'NZ', 'PH', 'SG', 'US'];
const APPLE_EN = ['GB', 'AU', 'IN', 'ZA', 'CA', 'IE', 'NZ', 'SG', 'PH', 'US'];

/** The recogniser language for the app language and the person's country. */
export function speechLocale(base: string, country?: string) {
  if (!base.startsWith('en') || !country) return base;
  const known = Platform.OS === 'ios' ? APPLE_EN : GOOGLE_EN;
  return known.includes(country) ? `en-${country}` : base;
}

export type ListenerOptions = {
  enabled: boolean;
  codeWord: string;
  /** How many times the phrase must be said (within 30 seconds). */
  repeats?: number;
  /** Recogniser language, e.g. en-NG. */
  locale?: string;
  onDetected: () => void;
  /** Live feedback for the test screen: what was heard and how many times the phrase counted so far. */
  onHeard?: (transcript: string, count: number) => void;
  /** Change this to start again (e.g. from a tap, which some browsers require). */
  retryKey?: number;
};

/**
 * Listens continuously for the user's secret code phrase and calls `onDetected` once when it has been
 * heard `repeats` times. Recognisers stop after silence, so we restart on every "end" while still enabled.
 */
export function useCodeWordListener({ enabled, codeWord, repeats = 1, locale = 'en-US', onDetected, onHeard, retryKey = 0 }: ListenerOptions): ListenerStatus {
  const [status, setStatus] = useState<ListenerStatus>('off');
  const cb = useRef({ onDetected, onHeard });
  cb.current = { onDetected, onHeard };

  useEffect(() => {
    if (!enabled || codeWord.trim().length < 3) {
      setStatus('off');
      return;
    }
    const mod = Speech;
    if (!mod || !safe(() => mod.isRecognitionAvailable(), false)) {
      setStatus('unavailable');
      return;
    }

    let active = true;
    let fired = false;
    let restartTimer: ReturnType<typeof setTimeout> | undefined;
    // Times the phrase was heard in finished stretches of speech, and in the stretch still being recognised.
    let hits: number[] = [];
    let pending = 0;

    const total = () => {
      const now = Date.now();
      hits = hits.filter((t) => now - t < REPEAT_WINDOW_MS);
      return hits.length + pending;
    };
    const commitPending = () => {
      for (let i = 0; i < pending; i++) hits.push(Date.now());
      pending = 0;
    };

    const start = () => {
      if (!active || fired) return;
      safe(
        () =>
          mod.start({
            lang: locale,
            interimResults: true,
            continuous: true,
            // On web the library glues alternatives together in partial results, so ask for one there.
            maxAlternatives: Platform.OS === 'web' ? 1 : 3,
            // Tell the recogniser which words to expect (iOS and Android).
            contextualStrings: [codeWord],
            // Keep other audio (music, calls) working while we listen.
            iosCategory: { category: 'playAndRecord', categoryOptions: ['defaultToSpeaker', 'allowBluetooth', 'mixWithOthers'], mode: 'measurement' },
          }),
        undefined,
      );
    };
    const restart = (delay: number) => {
      clearTimeout(restartTimer);
      restartTimer = setTimeout(start, delay);
    };

    const subs = [
      mod.addListener('start', () => active && setStatus('listening')),
      mod.addListener('result', (e) => {
        if (fired || !e?.results?.length) return;
        // The results are alternative guesses of the same speech: take the guess with the most matches,
        // never add them up.
        let best = 0;
        let bestText = e.results[0].transcript;
        for (const r of e.results) {
          const n = countCodeWord(r.transcript, codeWord);
          if (n > best) (best = n), (bestText = r.transcript);
        }
        pending = best;
        if (e.isFinal) commitPending();
        const count = total();
        cb.current.onHeard?.(bestText, count);
        if (count >= repeats) {
          fired = true;
          safe(() => mod.abort(), undefined);
          cb.current.onDetected();
        }
      }),
      mod.addListener('end', () => {
        commitPending(); // some recognisers stop without a final result
        if (active && !fired) restart(300);
      }),
      mod.addListener('error', (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          active = false;
          setStatus('denied');
        } else if (active && !fired) {
          restart(1500); // "no-speech", "aborted", network blips, etc.
        }
      }),
    ];

    setStatus('starting');
    if (Platform.OS === 'web') {
      // Browsers ask for the microphone themselves on start. Starting right away (not after an await) keeps
      // us inside the tap that started listening, which Safari can require.
      start();
    } else {
      mod
        .requestPermissionsAsync()
        .then((p) => {
          if (!p.granted) {
            active = false;
            setStatus('denied');
          } else start();
        })
        .catch(() => setStatus('unavailable'));
    }

    return () => {
      active = false;
      clearTimeout(restartTimer);
      subs.forEach((s) => s.remove());
      safe(() => mod.abort(), undefined);
    };
  }, [enabled, codeWord, repeats, locale, retryKey]);

  return status;
}

// The always-on listener (rides and safety watches) shares its state so screens can show whether it's working.
let guard = { status: 'off' as ListenerStatus, retry: () => {} };
const guardSubs = new Set<() => void>();
export function setGuardState(next: typeof guard) {
  if (next.status === guard.status && next.retry === guard.retry) return;
  guard = next;
  guardSubs.forEach((l) => l());
}
export function useGuardState() {
  return useSyncExternalStore(
    (l) => (guardSubs.add(l), () => void guardSubs.delete(l)),
    () => guard,
    () => guard,
  );
}

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}
