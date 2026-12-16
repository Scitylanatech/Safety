import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  type RecordingOptions,
} from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { uploadAudioChunk } from '@/lib/api';
import { getFix } from '@/lib/location';
import { persistMedia } from '@/lib/media';
import { sleep } from '@/lib/util';

/** Short chunks so contacts hear something within seconds, and a stolen phone loses little. */
const CHUNK_MS = 20_000;

// Mono, 64 kbps AAC: ~160 KB per chunk, light enough for weak mobile data.
const OPTIONS: RecordingOptions = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 };

export type RecorderState = {
  status: 'idle' | 'denied' | 'recording' | 'stopped' | 'error';
  elapsedMs: number;
  chunksRecorded: number;
  chunksUploaded: number;
  pendingUploads: number;
};

/**
 * Records continuously in 20s chunks while `active`. Each chunk is kept on the device and,
 * when there is a server incident id, uploaded (with retries) for contacts to listen to.
 */
export function useSosRecorder(active: boolean, incidentId: string | undefined, localFolder: string) {
  const recorder = useAudioRecorder(OPTIONS);
  const [state, setState] = useState<RecorderState>({
    status: 'idle',
    elapsedMs: 0,
    chunksRecorded: 0,
    chunksUploaded: 0,
    pendingUploads: 0,
  });
  const incidentRef = useRef(incidentId);
  incidentRef.current = incidentId;
  const queue = useRef<{ uri: string; index: number }[]>([]);
  const draining = useRef(false);

  const drain = async () => {
    if (draining.current) return;
    draining.current = true;
    try {
      while (queue.current.length && incidentRef.current) {
        const item = queue.current[0];
        let ok = false;
        for (let attempt = 0; attempt < 4 && !ok; attempt++) {
          try {
            const loc = await getFix({ fast: true, timeoutMs: 3000 });
            await uploadAudioChunk(incidentRef.current, item.uri, item.index, loc);
            ok = true;
          } catch {
            await sleep(2000 * (attempt + 1));
          }
        }
        if (!ok) break; // keep it queued; try again after the next chunk
        queue.current.shift();
        setState((s) => ({ ...s, chunksUploaded: s.chunksUploaded + 1, pendingUploads: queue.current.length }));
      }
    } finally {
      draining.current = false;
    }
  };

  // Once the server incident exists, upload anything recorded before it was created.
  useEffect(() => {
    if (incidentId) drain();
  }, [incidentId]);

  useEffect(() => {
    if (!active) return;
    let running = true;
    let index = 0;
    const startedAt = Date.now();
    const tick = setInterval(() => setState((s) => ({ ...s, elapsedMs: Date.now() - startedAt })), 1000);

    (async () => {
      const perm = await requestRecordingPermissionsAsync().catch(() => ({ granted: false }));
      if (!perm.granted) return setState((s) => ({ ...s, status: 'denied' }));
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        allowsBackgroundRecording: true,
        shouldPlayInBackground: true,
      }).catch(() => {});
      setState((s) => ({ ...s, status: 'recording' }));

      while (running) {
        try {
          await recorder.prepareToRecordAsync();
          recorder.record();
          for (let waited = 0; waited < CHUNK_MS && running; waited += 250) await sleep(250);
          await recorder.stop();
          const temp = recorder.uri;
          if (temp) {
            const i = index++;
            const ext = Platform.OS === 'web' ? 'webm' : 'm4a';
            // Timestamped so a restarted loop (e.g. after reopening the screen) never overwrites earlier evidence.
            const uri = await persistMedia(temp, localFolder, `chunk-${Date.now()}-${String(i).padStart(3, '0')}.${ext}`).catch(() => temp);
            queue.current.push({ uri, index: i });
            setState((s) => ({ ...s, chunksRecorded: s.chunksRecorded + 1, pendingUploads: queue.current.length }));
            drain();
          }
        } catch {
          setState((s) => ({ ...s, status: 'error' }));
          await sleep(1000); // e.g. mic briefly busy; try again
          if (running) setState((s) => ({ ...s, status: 'recording' }));
        }
      }
    })();

    return () => {
      running = false;
      clearInterval(tick);
      setState((s) => ({ ...s, status: 'stopped' }));
    };
  }, [active, localFolder]);

  return state;
}
