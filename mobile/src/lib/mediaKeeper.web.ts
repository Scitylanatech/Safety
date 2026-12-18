/**
 * Ask for the microphone and camera once, not every time.
 *
 * The recorder asks the browser for the microphone again for every audio chunk, and the camera asks again
 * for its permission check and then for the preview. On iPhone home-screen apps each of those requests can
 * bring up the "Allow microphone / camera" popup again. Here the first stream is kept and every later
 * request gets a copy of it, so the browser is only asked once. When nothing has used it for a short
 * while it is closed, so the mic/camera light does not stay on.
 */
type Kept = { master: MediaStream; users: Set<MediaStream>; idle?: ReturnType<typeof setTimeout> };

const IDLE_MS = { audio: 45_000, video: 20_000 };
const kept = new Map<string, Kept>();

const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;

if (md?.getUserMedia && !(md as { __kept?: boolean }).__kept) {
  const original = md.getUserMedia.bind(md);
  (md as { __kept?: boolean }).__kept = true;

  const keyOf = (c?: MediaStreamConstraints) => {
    if (!c) return undefined;
    if (c.video) return `video:${JSON.stringify(c.video)}:${c.audio ? 'a' : ''}`;
    if (c.audio === true) return 'audio';
    return undefined; // unusual constraints: leave them to the browser
  };
  const alive = (s: MediaStream) => s.getTracks().length > 0 && s.getTracks().every((t) => t.readyState === 'live');

  const release = (key: string, entry: Kept, copy: MediaStream) => {
    entry.users.delete(copy);
    if (entry.users.size || entry.idle) return;
    entry.idle = setTimeout(() => {
      if (entry.users.size) return;
      entry.master.getTracks().forEach((t) => t.stop());
      if (kept.get(key) === entry) kept.delete(key);
    }, key === 'audio' ? IDLE_MS.audio : IDLE_MS.video);
  };

  md.getUserMedia = async (constraints?: MediaStreamConstraints) => {
    const key = keyOf(constraints);
    if (!key) return original(constraints);
    let entry = kept.get(key);
    if (!entry || !alive(entry.master)) {
      entry?.master.getTracks().forEach((t) => t.stop());
      // A new camera needs the old one closed first (phones can't open two).
      if (key.startsWith('video'))
        for (const [k, e] of kept)
          if (k.startsWith('video')) {
            e.master.getTracks().forEach((t) => t.stop());
            kept.delete(k);
          }
      entry = { master: await original(constraints), users: new Set() };
      kept.set(key, entry);
    }
    clearTimeout(entry.idle);
    entry.idle = undefined;
    const copy = entry.master.clone();
    entry.users.add(copy);
    const e = entry;
    // When the app stops its copy, count it as released.
    for (const track of copy.getTracks()) {
      const stop = track.stop.bind(track);
      track.stop = () => {
        stop();
        if (copy.getTracks().every((t) => t.readyState === 'ended')) release(key, e, copy);
      };
    }
    return copy;
  };
}

export {};
