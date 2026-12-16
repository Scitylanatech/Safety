import { View } from 'react-native';
import { Chip, P } from '@/components/ui';
import { useT } from '@/i18n';
import { GENDERS, genderLabel } from '@/lib/emergency';
import type { Gender } from '@/lib/types';

/** Optional. Shown to contacts on the live SOS page and to the SafeNg team. Never in the SMS. */
export function GenderPicker({ value, onChange }: { value?: Gender; onChange: (g: Gender) => void }) {
  const t = useT();
  return (
    <>
      <P muted>{t('gender.help')}</P>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {GENDERS.map((g) => (
          <Chip key={g} label={genderLabel(t, g)} selected={value === g} onPress={() => onChange(g)} />
        ))}
      </View>
    </>
  );
}
