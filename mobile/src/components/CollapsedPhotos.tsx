import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useT } from '@/i18n';
import { colors, radius, space } from '@/theme';

/**
 * Hides ride photos until tapped, so someone glancing at the screen (e.g. the driver) can't see them.
 * Closed by default every time the screen opens.
 */
export function CollapsedPhotos({ count, children }: { count: number; children: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!count) return null;
  return (
    <View style={{ gap: space(3) }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: space(3), borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}
      >
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>
          {open ? t('photos.hide') : t('photos.show', { count })}
        </Text>
        <Text style={{ color: colors.mint, fontWeight: '800', fontSize: 16 }}>{open ? '▴' : '▾'}</Text>
      </Pressable>
      {open ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(3), justifyContent: 'space-between' }}>{children}</View> : null}
    </View>
  );
}
