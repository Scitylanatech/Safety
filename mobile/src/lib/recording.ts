import { RecordingPresets, type RecordingOptions } from 'expo-audio';
import { Platform } from 'react-native';

/**
 * In the browser, record AAC in MP4 when the browser can (Chrome, Edge, Safari): every phone and browser
 * plays it, including the admin and contacts' pages on an iPhone. Otherwise (e.g. Firefox) fall back to WebM.
 */
function webMimeType() {
  const can = (t: string) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(t);
  return ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(can);
}

/** Mono, 64 kbps: about 160 KB per 20 s, light enough for weak mobile data. */
export function recordingOptions(): RecordingOptions {
  const base = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 };
  if (Platform.OS !== 'web') return base;
  return { ...base, web: { ...base.web, mimeType: webMimeType() ?? base.web?.mimeType, bitsPerSecond: 64000 } };
}

/** File extension for a recording made with recordingOptions() on this device. */
export const recordingExt = () => (Platform.OS !== 'web' ? 'm4a' : webMimeType()?.startsWith('audio/mp4') ? 'm4a' : 'webm');
