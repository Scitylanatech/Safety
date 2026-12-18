import { useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { CameraCapture } from '@/components/CameraCapture';
import { CollapsedPhotos } from '@/components/CollapsedPhotos';
import { StampedPhoto } from '@/components/MediaImage';
import { Button, Card, Chip, Field, H2, P } from '@/components/ui';
import { useT, type T } from '@/i18n';
import type { Key } from '@/i18n/en';
import { readPlateFromPhoto } from '@/lib/api';
import { getFix } from '@/lib/location';
import type { GeoPoint, WatchPhoto, WatchPhotoKind } from '@/lib/types';
import { uid } from '@/lib/util';
import { colors, space } from '@/theme';

export const WATCH_PHOTO_KINDS: WatchPhotoKind[] = ['place', 'person', 'vehicle', 'other'];
export const MAX_WATCH_PHOTOS = 12;
export const kindLabel = (t: T, k: WatchPhotoKind) => t(`wphoto.kind.${k}` as Key);

/** A photo just taken, before it is added: `uri` is the camera's temporary file. */
export type NewWatchPhoto = Omit<WatchPhoto, 'uploaded'>;

/**
 * Photos for a safety watch: the building, the person you're meeting, their car, or anything with an
 * identification. Taking one opens the camera; then you can add a short note (the plate is read for cars).
 */
export function WatchPhotos({
  photos,
  onAdd,
  onRemove,
  busy,
  status,
}: {
  photos: (WatchPhoto | NewWatchPhoto)[];
  onAdd: (p: NewWatchPhoto) => void | Promise<void>;
  /** Only for photos not yet saved on the server. */
  onRemove?: (id: string) => void;
  busy?: boolean;
  status?: string;
}) {
  const t = useT();
  const [camera, setCamera] = useState<WatchPhotoKind>();
  const [draft, setDraft] = useState<NewWatchPhoto>();
  const [reading, setReading] = useState(false);
  const captionEdited = useRef(false);
  const full = photos.length >= MAX_WATCH_PHOTOS;

  const captured = async (tempUri: string) => {
    const kind = camera!;
    setCamera(undefined);
    captionEdited.current = false;
    const location: GeoPoint | undefined = await getFix({ fast: true, timeoutMs: 3000 }).catch(() => undefined);
    const p: NewWatchPhoto = { id: uid(), kind, uri: tempUri, takenAt: Date.now(), location };
    setDraft(p);
    if (kind === 'vehicle') {
      setReading(true);
      readPlateFromPhoto(tempUri)
        .then((found) => {
          if (found && !captionEdited.current) setDraft((d) => (d && d.id === p.id ? { ...d, caption: t('wphoto.plateCaption', { plate: found.plate }) } : d));
        })
        .catch(() => {})
        .finally(() => setReading(false));
    }
  };

  const add = async () => {
    if (!draft) return;
    await onAdd({ ...draft, caption: draft.caption?.trim() || undefined });
    setDraft(undefined);
  };

  return (
    <Card style={{ gap: space(2) }}>
      <H2>📷 {t('wphoto.title')}</H2>
      <P muted>{t('wphoto.body')}</P>

      {draft ? (
        <View style={{ gap: space(2) }}>
          <StampedPhoto uri={draft.uri} label={kindLabel(t, draft.kind)} takenAt={draft.takenAt} location={draft.location} />
          <Field
            label={t('wphoto.caption')}
            value={draft.caption ?? ''}
            onChangeText={(v) => {
              captionEdited.current = true;
              setDraft({ ...draft, caption: v });
            }}
            placeholder={t(`wphoto.captionPh.${draft.kind}` as Key)}
            maxLength={120}
            hint={reading ? t('wphoto.readingPlate') : undefined}
          />
          <View style={{ flexDirection: 'row', gap: space(2) }}>
            <Button title={t('wphoto.discard')} variant="ghost" onPress={() => setDraft(undefined)} style={{ flex: 1 }} />
            <Button title={t('wphoto.add')} onPress={add} loading={busy} style={{ flex: 1 }} />
          </View>
        </View>
      ) : full ? (
        <P muted>{t('wphoto.full', { max: MAX_WATCH_PHOTOS })}</P>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          {WATCH_PHOTO_KINDS.map((k) => (
            <Chip key={k} label={`+ ${kindLabel(t, k)}`} onPress={() => setCamera(k)} />
          ))}
        </View>
      )}

      {status ? <P muted>{status}</P> : null}

      <CollapsedPhotos count={photos.length}>
        {photos.map((p) => (
          <View key={p.id} style={{ gap: space(1) }}>
            <StampedPhoto uri={p.uri} label={[kindLabel(t, p.kind), p.caption].filter(Boolean).join(': ')} takenAt={p.takenAt} location={p.location} />
            {onRemove && !(p as WatchPhoto).uploaded ? (
              <Pressable accessibilityRole="button" onPress={() => onRemove(p.id)} style={{ alignSelf: 'flex-end' }}>
                <Text style={{ color: colors.red, fontWeight: '700' }}>{t('wphoto.remove')}</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </CollapsedPhotos>

      <Modal visible={!!camera} animationType="slide" onRequestClose={() => setCamera(undefined)}>
        {camera ? (
          <CameraCapture
            key={camera}
            title={t(`wphoto.camTitle.${camera}` as Key)}
            instructions={t(`wphoto.camHelp.${camera}` as Key)}
            note={camera === 'vehicle' ? t('ride.plateClearNote') : undefined}
            onCancel={() => setCamera(undefined)}
            onCapture={captured}
          />
        ) : null}
      </Modal>
    </Card>
  );
}
