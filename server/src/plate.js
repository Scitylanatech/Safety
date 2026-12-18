// Free number-plate reading (OCR) on our own server, with Tesseract (tesseract.js) — no outside service, no cost.
// Photos are cleaned up first (Jimp, plain JavaScript: no native build that can fail on the server), then we look for a Nigerian plate (ABC 123 DE) and fix the usual
// OCR mix-ups (0/O, 1/I, 5/S, 8/B…). The result is only a suggestion: the app always lets people correct it.
import os from 'node:os';
import path from 'node:path';

// Loaded on first use, so the rest of the server keeps working even if the image tools can't load here.
let libs;
const loadLibs = async () =>
  (libs ??= Promise.all([import('jimp'), import('tesseract.js')]).then(([j, t]) => ({ Jimp: j.Jimp, ...t })).catch((e) => {
    libs = undefined;
    throw e;
  }));

const WHITELIST = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -';
const IDLE_MS = 5 * 60_000; // free the OCR engine's memory when nobody has used it for a while
const TO_LETTER = { 0: 'O', 1: 'I', 2: 'Z', 4: 'A', 5: 'S', 6: 'G', 7: 'T', 8: 'B' };
const TO_DIGIT = { O: '0', Q: '0', D: '0', U: '0', I: '1', L: '1', J: '1', Z: '2', S: '5', B: '8', G: '6', A: '4', T: '7' };
// Nigerian plates since 2011: 3 letters (local government area), 3 digits, 2 letters.
const NG_SHAPE = 'LLLDDDLL';

let workerPromise;
let idleTimer;
let queue = Promise.resolve();

async function getWorker() {
  workerPromise ??= (async () => {
    const { createWorker, PSM } = await loadLibs();
    const w = await createWorker('eng', 1, { cachePath: path.join(os.tmpdir(), 'safeng-tesseract') });
    await w.setParameters({ tessedit_char_whitelist: WHITELIST, tessedit_pageseg_mode: PSM.AUTO });
    return w;
  })().catch((e) => {
    workerPromise = undefined;
    libs = undefined;
    throw e;
  });
  return workerPromise;
}

function scheduleIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(async () => {
    const p = workerPromise;
    workerPromise = undefined;
    (await p?.catch(() => null))?.terminate().catch(() => {});
  }, IDLE_MS);
  idleTimer.unref?.();
}

/** Bend one window of 8 characters into the Nigerian plate shape. Returns { plate, fixes } or null. */
function fitShape(win) {
  let fixes = 0;
  let out = '';
  for (let i = 0; i < NG_SHAPE.length; i++) {
    const c = win[i];
    if (NG_SHAPE[i] === 'L') {
      if (/[A-Z]/.test(c)) out += c;
      else if (TO_LETTER[c]) (out += TO_LETTER[c]), fixes++;
      else return null;
    } else if (/[0-9]/.test(c)) out += c;
    else if (TO_DIGIT[c]) (out += TO_DIGIT[c]), fixes++;
    else return null;
  }
  return { plate: `${out.slice(0, 3)} ${out.slice(3, 6)} ${out.slice(6)}`, fixes };
}

/** Pick the most plate-like text from what OCR read. Exported for tests. */
export function pickPlate(text) {
  const lines = String(text || '')
    .toUpperCase()
    .split('\n')
    .map((l) => l.replace(/[^A-Z0-9]/g, ''))
    .filter(Boolean);
  let best = null;
  // Each line on its own first (the plate number is one line), then short neighbouring lines joined
  // (OCR sometimes splits "KJA" and "123 AB"), but never a state name glued onto a plate line.
  const joined = lines.slice(1).map((l, i) => lines[i] + l).filter((s) => s.length <= 9);
  const sources = [...lines, ...joined];
  for (const [si, s] of sources.entries()) {
    for (let i = 0; i + NG_SHAPE.length <= s.length; i++) {
      const fit = fitShape(s.slice(i, i + NG_SHAPE.length));
      if (!fit || fit.fixes > 2) continue;
      const score = fit.fixes + (si >= lines.length ? 0.5 : 0) + (s.length > 10 ? 0.25 : 0);
      if (!best || score < best.score) best = { ...fit, score };
    }
  }
  if (best) return { plate: best.plate, confidence: best.fixes === 0 ? 'high' : 'medium' };
  // Not a Nigerian-style plate: the line that looks most like a plate (letters and digits, 5–9 long).
  const generic = lines
    .filter((l) => l.length >= 5 && l.length <= 9 && /[A-Z].*[A-Z]/.test(l) && /\d.*\d/.test(l))
    .sort((a, b) => b.length - a.length)[0];
  return generic ? { plate: generic, confidence: 'low' } : null;
}

// Tesseract reads best when letters are a moderate size and not touching the edge, so try a few sizes
// with a white margin. Close-ups (huge letters) are caught by the small sizes, whole-car shots by the large.
const VARIANTS = [
  { width: 1000 },
  { width: 700 },
  { width: 1400 },
  { width: 500 },
  { width: 1000, threshold: 140 },
];
async function prepare(buf, v) {
  const { Jimp } = await loadLibs();
  const img = (await Jimp.read(buf)).resize({ w: v.width }).greyscale().normalize(); // Jimp applies the photo's EXIF rotation when reading
  if (v.threshold) img.threshold({ max: v.threshold }); // pure black and white
  // White border: Tesseract reads text that touches the edge badly.
  const pad = new Jimp({ width: img.width + 80, height: img.height + 80, color: 0xffffffff });
  pad.composite(img, 40, 40);
  return pad.getBuffer('image/png');
}

/** Read a plate from a photo. Resolves to { plate, confidence } or null; never throws. */
export function readPlate(buf) {
  const job = queue.then(async () => {
    try {
      const worker = await getWorker();
      let best = null;
      for (const v of VARIANTS) {
        const { data } = await worker.recognize(await prepare(buf, v));
        const found = pickPlate(data.text);
        const rank = { high: 3, medium: 2, low: 1 };
        if (found && (!best || rank[found.confidence] > rank[best.confidence])) best = found;
        if (best?.confidence === 'high') break;
      }
      return best;
    } catch (e) {
      console.error('[plate] OCR failed:', e.message);
      return null;
    } finally {
      scheduleIdle();
    }
  });
  queue = job.catch(() => {});
  return job;
}
