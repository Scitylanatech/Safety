// Minimal JSON-file store. Good enough for an MVP; swap for Postgres when you scale.
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const empty = () => ({ incidents: {}, rides: {}, reports: {}, admins: {}, audit: {}, meta: {}, users: {}, emailCodes: {}, watches: {}, sosTests: {}, nearbyAlerts: {}, nearbyTokens: {}, donations: {}, gameIdeas: {}, icons: {} });
let db = fs.existsSync(DB_FILE) ? { ...empty(), ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) } : empty();

let writing = Promise.resolve();
function persist() {
  // Serialise writes and write atomically so a crash never leaves a half-written file.
  writing = writing.then(async () => {
    const tmp = DB_FILE + '.tmp';
    await fs.promises.writeFile(tmp, JSON.stringify(db, null, 2));
    await fs.promises.rename(tmp, DB_FILE);
  });
  return writing;
}

export function get(table, id) {
  return db[table][id];
}

export async function put(table, id, value) {
  db[table][id] = value;
  await persist();
  return value;
}

export async function update(table, id, fn) {
  const current = db[table][id];
  if (!current) return undefined;
  db[table][id] = fn(current) ?? current;
  await persist();
  return db[table][id];
}

/** All rows of a table, newest first. */
export function all(table) {
  return Object.values(db[table]).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function removeMany(table, ids) {
  for (const id of ids) delete db[table][id];
  await persist();
}
