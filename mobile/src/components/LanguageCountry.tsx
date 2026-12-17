import { Text, View } from 'react-native';
import { deviceRegion, LANGS, useLang, useT } from '@/i18n';
import { DEFAULT_COUNTRY, emergencyFor } from '@/lib/countries';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';
import { CountryPicker } from './CountryPicker';
import { Chip } from './ui';

/**
 * Language and country, saved as soon as they're picked so the whole app switches at once.
 * The country sets the default phone code for contacts and the emergency numbers shown.
 */
export function LanguageCountry() {
  const app = useApp();
  const t = useT();
  const lang = useLang();
  const country = app.profile.country ?? deviceRegion() ?? DEFAULT_COUNTRY;
  const emergency = emergencyFor(country);
  return (
    <View style={{ gap: space(3) }}>
      <View style={{ gap: space(2) }}>
        <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 }}>{t('lang.label')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
          {LANGS.map((l) => (
            <Chip key={l.key} label={l.name} selected={lang === l.key} onPress={() => app.setProfile({ lang: l.key })} />
          ))}
        </View>
      </View>
      <CountryPicker label={t('country.label')} value={country} onChange={(iso) => app.setProfile({ country: iso })} showName />
      <Text style={{ color: colors.muted, fontSize: 13 }}>
        {t('country.emergency', { number: emergency.police && emergency.police !== emergency.general ? `${emergency.general} / ${emergency.police}` : emergency.general })}
        {emergency.verified ? '' : ` ${t('country.checkLocal')}`}
      </Text>
    </View>
  );
}
