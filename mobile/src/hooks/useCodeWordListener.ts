import { useEffect, useRef, useState } from 'react';
import { containsCodeWord } from '@/lib/util';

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

/**
 * Listens continuously for the user's secret code word and calls `onDetected` once when heard.
 * Recognisers stop after silence, so we restart on every "end" while still enabled.
 */
export function useCodeWordListener(enabled: boolean, codeWord: string, onDetected: () => void): ListenerStatus {
  const [status, setStatus] = useState<ListenerStatus>('off');
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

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

    const start = () => {
      if (!active || fired) return;
      safe(() =>
        mod.start({
          lang: 'en-US',
          interimResults: true,
          continuous: true,
          maxAlternatives: 3,
          // Keep other audio (music, calls) working while we listen.
          iosCategory: { category: 'playAndRecord', categoryOptions: ['defaultToSpeaker', 'allowBluetooth', 'mixWithOthers'], mode: 'measurement' },
        }),
      undefined);
    };
    const restart = (delay: number) => {
      clearTimeout(restartTimer);
      restartTimer = setTimeout(start, delay);
    };

    const subs = [
      mod.addListener('start', () => active && setStatus('listening')),
      mod.addListener('result', (e) => {
        if (fired) return;
        const heard = e.results.map((r) => r.transcript).join(' ');
        if (containsCodeWord(heard, codeWord)) {
          fired = true;
          safe(() => mod.abort(), undefined);
          onDetectedRef.current();
        }
      }),
      mod.addListener('end', () => active && !fired && restart(400)),
      mod.addListener('error', (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          active = false;
          setStatus('denied');
        } else if (active && !fired) {
          restart(1500); // "no-speech", network blips, etc.
        }
      }),
    ];

    setStatus('starting');
    mod
      .requestPermissionsAsync()
      .then((p) => {
        if (!p.granted) {
          active = false;
          setStatus('denied');
        } else start();
      })
      .catch(() => setStatus('unavailable'));

    return () => {
      active = false;
      clearTimeout(restartTimer);
      subs.forEach((s) => s.remove());
      safe(() => mod.abort(), undefined);
    };
  }, [enabled, codeWord]);

  return status;
}

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}
