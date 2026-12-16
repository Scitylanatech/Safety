// Native media storage: files live in the app's document directory, which the OS does not purge.
import { Directory, File, Paths } from 'expo-file-system';

const root = new Directory(Paths.document, 'safeng');

/** Copy a temporary capture (camera/recorder) into permanent app storage. Returns the new uri. */
export async function persistMedia(tempUri: string, folder: string, name: string): Promise<string> {
  const dir = new Directory(root, folder);
  if (!dir.exists) dir.create({ intermediates: true });
  const dest = new File(dir, name);
  if (dest.exists) dest.delete();
  await new File(tempUri).copy(dest);
  return dest.uri;
}

export async function deleteMediaFolder(folder: string) {
  const dir = new Directory(root, folder);
  if (dir.exists) dir.delete();
}

/** Uri usable by <Image>/<audio>. On native, stored uris are already usable. */
export async function displayUri(uri: string) {
  return uri;
}

export async function appendMedia(form: FormData, field: string, uri: string, name: string, type: string) {
  // React Native's FormData accepts { uri, name, type } and streams the file from disk.
  form.append(field, { uri, name, type } as unknown as Blob);
}
