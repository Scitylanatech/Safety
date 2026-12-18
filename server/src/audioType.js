// Recordings must be served with the right type or browsers refuse to play them. Phones and browsers record
// different formats (iPhones make MP4/AAC even when asked for WebM), so we look at the file itself, not its name.
import fs from 'node:fs';
import path from 'node:path';
import * as db from './db.js';
import { UPLOAD_DIR } from './db.js';

/** The real audio format of a file, from its first bytes: 'm4a', 'webm', 'ogg', 'wav', 'mp3' or null. */
export function sniffAudio(head) {
  if (head.length >= 12 && head.toString('latin1', 4, 8) === 'ftyp') return head.toString('latin1', 8, 11) === '3gp' ? '3gp' : 'm4a';
  if (head.length >= 4 && head.readUInt32BE(0) === 0x1a45dfa3) return 'webm';
  if (head.toString('latin1', 0, 4) === 'OggS') return 'ogg';
  if (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WAVE') return 'wav';
  if (head.toString('latin1', 0, 3) === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)) return 'mp3';
  return null;
}

/** Rename an uploaded recording so its extension matches what's inside. Returns the (possibly new) file name. */
export function fixAudioFile(name) {
  if (!name || name.includes('/') || name.includes('..')) return name;
  const file = path.join(UPLOAD_DIR, name);
  try {
    const fd = fs.openSync(file, 'r');
    const head = Buffer.alloc(16);
    fs.readSync(fd, head, 0, 16, 0);
    fs.closeSync(fd);
    const kind = sniffAudio(head);
    const ext = path.extname(name).slice(1).toLowerCase();
    if (!kind || kind === ext) return name;
    const fixed = `${path.basename(name, path.extname(name))}.${kind}`;
    fs.renameSync(file, path.join(UPLOAD_DIR, fixed));
    return fixed;
  } catch {
    return name; // missing or unreadable: leave it
  }
}

/** Rename an uploaded SOS video so it ends in .vid.mp4 or .vid.webm (served as video, played in a video player). */
export function fixVideoFile(name) {
  if (!name || name.includes('/') || name.includes('..')) return name;
  const file = path.join(UPLOAD_DIR, name);
  try {
    const fd = fs.openSync(file, 'r');
    const head = Buffer.alloc(16);
    fs.readSync(fd, head, 0, 16, 0);
    fs.closeSync(fd);
    const kind = sniffAudio(head);
    const ext = kind === 'm4a' || kind === '3gp' ? 'mp4' : kind === 'webm' ? 'webm' : null;
    if (!ext) return name;
    const fixed = `${path.basename(name, path.extname(name))}.vid.${ext}`;
    if (fixed !== name) fs.renameSync(file, path.join(UPLOAD_DIR, fixed));
    return fixed;
  } catch {
    return name;
  }
}

/** One-off repair of recordings saved before files were checked (e.g. iPhone MP4 audio saved as .webm). */
export async function repairAudioFiles() {
  let fixed = 0;
  for (const inc of db.all('incidents')) {
    if (!inc.audio?.length) continue;
    const names = inc.audio.map((a) => (a.video ? a.file : fixAudioFile(a.file)));
    const changed = names.filter((n, k) => n !== inc.audio[k].file).length;
    if (!changed) continue;
    fixed += changed;
    await db.update('incidents', inc.id, (i) => void (i.audio = i.audio.map((a, k) => ({ ...a, file: names[k] ?? a.file }))));
  }
  for (const r of db.all('reports')) {
    if (!r.audio) continue;
    const name = fixAudioFile(r.audio);
    if (name !== r.audio) {
      fixed++;
      await db.update('reports', r.id, (x) => void (x.audio = name));
    }
  }
  if (fixed) console.log(`[audio] fixed the type of ${fixed} recording(s)`);
  return fixed;
}
