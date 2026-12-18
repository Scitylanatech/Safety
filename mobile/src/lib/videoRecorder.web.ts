import type { VideoSession } from './videoRecorder';
export type { VideoSession };

/** MP4 (H.264 + AAC) where the browser can, so every phone plays the clips; otherwise WebM. */
function mimeType() {
  const can = (t: string) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(t);
  return ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'].find(can);
}

/**
 * SOS video with sound from the back camera, recorded in short self-contained clips (each one plays on its
 * own). Small picture and low bitrate: about 1 MB per 20 s, light enough for weak mobile data.
 * Nothing is shown on screen: the page can show a quiz on top while this records.
 */
export async function startVideo(): Promise<VideoSession | null> {
  const mime = mimeType();
  if (!mime || !navigator.mediaDevices?.getUserMedia) return null;
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15, max: 24 } },
    audio: true,
  });
  if (!stream.getVideoTracks().length) {
    stream.getTracks().forEach((t) => t.stop());
    return null;
  }
  // Some phones (iPhone) only keep the camera running while the stream plays somewhere: a 1px invisible video.
  const sink = document.createElement('video');
  sink.muted = true;
  sink.playsInline = true;
  sink.setAttribute('playsinline', '');
  sink.setAttribute('aria-hidden', 'true');
  sink.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0.01;pointer-events:none;z-index:-1';
  sink.srcObject = stream;
  document.body.appendChild(sink);
  sink.play().catch(() => {});

  let current: MediaRecorder | undefined;
  return {
    ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm',
    mime: mime.split(';')[0],
    recordChunk: (ms, keepGoing) =>
      new Promise<string>((resolve, reject) => {
        const parts: Blob[] = [];
        const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 350_000, audioBitsPerSecond: 64_000 });
        current = rec;
        rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
        rec.onerror = () => reject(new Error('video recorder error'));
        rec.onstop = () => {
          current = undefined;
          if (!parts.length) return reject(new Error('empty clip'));
          resolve(URL.createObjectURL(new Blob(parts, { type: mime.split(';')[0] })));
        };
        rec.start();
        const started = Date.now();
        const timer = setInterval(() => {
          if (Date.now() - started >= ms || !keepGoing() || stream.getVideoTracks()[0]?.readyState !== 'live') {
            clearInterval(timer);
            if (rec.state !== 'inactive') rec.stop();
          }
        }, 250);
      }),
    stop: () => {
      if (current && current.state !== 'inactive') current.stop();
      stream.getTracks().forEach((t) => t.stop());
      sink.srcObject = null;
      sink.remove();
    },
  };
}
