import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View, type ImageStyle } from 'react-native';
import { displayUri } from '@/lib/media';
import type { GeoPoint } from '@/lib/types';
import { formatTime } from '@/lib/util';
import { colors } from '@/theme';

/** Image from a stored uri (resolves web idb:// uris to object URLs). */
export function MediaImage({ uri, style }: { uri: string; style?: ImageStyle }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let alive = true;
    displayUri(uri)
      .then((u) => alive && setSrc(u))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [uri]);
  return src ? <Image source={{ uri: src }} style={style} resizeMode="cover" /> : <View style={[style, { backgroundColor: colors.surfaceAlt }]} />;
}

/** Photo with a time + GPS stamp overlaid, like an evidence photo. */
export function StampedPhoto({ uri, label, takenAt, location }: { uri: string; label: string; takenAt: number; location?: GeoPoint }) {
  return (
    <View style={s.wrap}>
      <MediaImage uri={uri} style={s.img} />
      <View style={s.stamp}>
        <Text style={s.label}>{label}</Text>
        <Text style={s.meta}>{formatTime(takenAt)}</Text>
        {location ? <Text style={s.meta}>{`${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}`}</Text> : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { width: '48%', aspectRatio: 3 / 4, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  img: { width: '100%', height: '100%' },
  stamp: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 8, backgroundColor: 'rgba(0,0,0,0.6)' },
  label: { color: '#fff', fontWeight: '700', fontSize: 13 },
  meta: { color: '#ddd', fontSize: 11, fontVariant: ['tabular-nums'] },
});
