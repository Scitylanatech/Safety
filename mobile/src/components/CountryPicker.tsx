import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LOCALES, useLang, useT } from '@/i18n';
import { COUNTRIES, countryByIso, countryName, flag } from '@/lib/countries';
import { colors, radius, space } from '@/theme';

/**
 * A country button ("🇳🇬 +234", or with the name) that opens a searchable list of every country.
 * Search matches the name in English or the app language, the ISO code or the dialling code.
 */
export function CountryPicker({
  value,
  onChange,
  showName = false,
  label,
}: {
  value?: string;
  onChange: (iso: string) => void;
  /** Show the country's name next to the flag (for "your country"), not just the dialling code. */
  showName?: boolean;
  label?: string;
}) {
  const t = useT();
  const lang = useLang();
  const locale = LOCALES[lang];
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const current = countryByIso(value);

  const list = useMemo(() => {
    const named = COUNTRIES.map((c) => ({ ...c, local: countryName(c, locale) })).sort((a, b) => a.local.localeCompare(b.local, locale));
    const s = q.trim().toLowerCase().replace(/^\+/, '');
    if (!s) return named;
    return named.filter((c) => c.local.toLowerCase().includes(s) || c.name.toLowerCase().includes(s) || c.iso.toLowerCase() === s || c.dial.startsWith(s));
  }, [q, locale]);

  return (
    <View style={{ gap: space(1) }}>
      {label ? <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('country.label')}: ${countryName(current, locale)} +${current.dial}`}
        onPress={() => (setQ(''), setOpen(true))}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space(2),
          backgroundColor: colors.surfaceAlt,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radius.md,
          paddingHorizontal: space(3),
          minHeight: 48,
        }}
      >
        <Text style={{ fontSize: 22 }}>{flag(current.iso)}</Text>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>
          {showName ? `${countryName(current, locale)}  ` : ''}
          <Text style={{ color: showName ? colors.muted : colors.text }}>+{current.dial}</Text>
        </Text>
        <Text style={{ color: colors.muted, marginLeft: 'auto' }}>▾</Text>
      </Pressable>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(4) }}>
            <TextInput
              autoFocus
              value={q}
              onChangeText={setQ}
              placeholder={t('country.search')}
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              style={{
                flex: 1,
                color: colors.text,
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: radius.md,
                paddingHorizontal: space(3),
                minHeight: 48,
                fontSize: 16,
              }}
            />
            <Pressable accessibilityRole="button" onPress={() => setOpen(false)} hitSlop={10}>
              <Text style={{ color: colors.mint, fontWeight: '700', fontSize: 16 }}>{t('common.cancel')}</Text>
            </Pressable>
          </View>
          <FlatList
            data={list}
            keyExtractor={(c) => c.iso}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={30}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onChange(item.iso);
                  setOpen(false);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space(3),
                  paddingHorizontal: space(4),
                  paddingVertical: space(3),
                  backgroundColor: item.iso === current.iso ? colors.surfaceAlt : undefined,
                }}
              >
                <Text style={{ fontSize: 22 }}>{flag(item.iso)}</Text>
                <Text style={{ color: colors.text, fontSize: 16, flex: 1 }}>{item.local}</Text>
                <Text style={{ color: colors.muted, fontSize: 15 }}>+{item.dial}</Text>
              </Pressable>
            )}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}
