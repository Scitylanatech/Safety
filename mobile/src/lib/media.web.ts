// Web media storage: blobs in IndexedDB (localStorage is far too small for photos).
// Stored uris look like "idb://<folder>/<name>".

const DB_NAME = 'safeng-media';
const STORE = 'files';
const PREFIX = 'idb://';

let dbPromise: Promise<IDBDatabase> | undefined;
function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const req = fn(d.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

async function blobFor(uri: string): Promise<Blob> {
  if (uri.startsWith(PREFIX)) {
    const blob = await tx<Blob | undefined>('readonly', (s) => s.get(uri.slice(PREFIX.length)));
    if (!blob) throw new Error('Media not found: ' + uri);
    return blob;
  }
  return (await fetch(uri)).blob(); // data: or blob: uri from camera/recorder
}

export async function persistMedia(tempUri: string, folder: string, name: string): Promise<string> {
  const key = `${folder}/${name}`;
  // Read the blob before opening the transaction: IndexedDB transactions auto-commit across awaits.
  const blob = await blobFor(tempUri);
  await tx('readwrite', (s) => s.put(blob, key));
  return PREFIX + key;
}

export async function deleteMediaFolder(folder: string) {
  const range = IDBKeyRange.bound(`${folder}/`, `${folder}/￿`);
  await tx('readwrite', (s) => s.delete(range));
  for (const [k, url] of objectUrls) {
    if (k.startsWith(`${PREFIX}${folder}/`)) {
      URL.revokeObjectURL(url);
      objectUrls.delete(k);
    }
  }
}

const objectUrls = new Map<string, string>();
export async function displayUri(uri: string) {
  if (!uri.startsWith(PREFIX)) return uri;
  let url = objectUrls.get(uri);
  if (!url) {
    url = URL.createObjectURL(await blobFor(uri));
    objectUrls.set(uri, url);
  }
  return url;
}

export async function appendMedia(form: FormData, field: string, uri: string, name: string, type: string) {
  const blob = await blobFor(uri);
  form.append(field, blob.type ? blob : new Blob([blob], { type }), name);
}
