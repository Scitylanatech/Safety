import { Linking, Text, type TextStyle } from 'react-native';
import { useT } from '@/i18n';
import { PRIVACY_URL, TERMS_URL } from '@/lib/contact';
import { colors } from '@/theme';

const open = (url: string) => Linking.openURL(url).catch(() => {});

/** "Privacy policy · Terms of use", or with `agree`: "By continuing, you agree to our Terms of use and Privacy policy." */
export function LegalLinks({ agree, style }: { agree?: boolean; style?: TextStyle }) {
  const t = useT();
  const link = (key: 'legal.terms' | 'legal.privacy', url: string) => (
    <Text key={key} accessibilityRole="link" onPress={() => open(url)} style={{ color: colors.mint, fontWeight: '600' }}>
      {t(key)}
    </Text>
  );
  const base: TextStyle = { color: colors.muted, fontSize: 13, textAlign: 'center', lineHeight: 19, ...style };
  if (!agree) {
    return (
      <Text style={base}>
        {link('legal.privacy', PRIVACY_URL)} · {link('legal.terms', TERMS_URL)}
      </Text>
    );
  }
  // The sentence has {terms} and {privacy} placeholders, in whatever order the language needs.
  const parts = t('legal.agree').split(/(\{terms\}|\{privacy\})/);
  return (
    <Text style={base}>
      {parts.map((p, i) =>
        p === '{terms}' ? link('legal.terms', TERMS_URL) : p === '{privacy}' ? link('legal.privacy', PRIVACY_URL) : <Text key={i}>{p}</Text>,
      )}
    </Text>
  );
}
