import { View } from 'react-native';
import { Chip, P } from '@/components/ui';
import { GENDERS } from '@/lib/emergency';
import type { Gender } from '@/lib/types';

/** Optional. Shown to contacts on the live SOS page and to the SafeNg team. Never in the SMS. */
export function GenderPicker({ value, onChange }: { value?: Gender; onChange: (g: Gender) => void }) {
  return (
    <>
      <P muted>Gender (optional): helps your contacts and responders describe you.</P>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {GENDERS.map((g) => (
          <Chip key={g.key} label={g.label} selected={value === g.key} onPress={() => onChange(g.key)} />
        ))}
      </View>
    </>
  );
}
