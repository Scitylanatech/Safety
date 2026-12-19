import { useState } from 'react';
import { View } from 'react-native';
import { CountryPicker } from '@/components/CountryPicker';
import { EmailSignIn } from '@/components/EmailSignIn';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { Banner, Field, P } from '@/components/ui';
import { useT } from '@/i18n';
import type { SignInResult } from '@/lib/api';
import { DEFAULT_COUNTRY, normalizePhone } from '@/lib/countries';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

/** The person's own number in international form, or null while it is not valid. */
export const ownPhone = (input: string, country: string) => (input.trim() ? normalizePhone(input, country) : null);

/**
 * Sign-up: a verified email (6-digit code or Google) and the person's phone number. Both are
 * required before anyone can use SafeNg, on any plan.
 */
export function AccountStep({
  phone,
  onPhone,
  phoneCountry,
  onPhoneCountry,
  showErrors,
  onSignedIn,
  onGoogle,
}: {
  phone: string;
  onPhone: (v: string) => void;
  phoneCountry: string;
  onPhoneCountry: (v: string) => void;
  showErrors: boolean;
  onSignedIn: (r: SignInResult) => void;
  onGoogle: (credential: string) => void;
}) {
  const t = useT();
  const { account } = useApp();
  const [phoneTouched, setPhoneTouched] = useState(false);
  const phoneOk = !!ownPhone(phone, phoneCountry);

  return (
    <View>
      {account.email ? (
        <Banner tone="success">{t('onb.emailVerified', { email: account.email })}</Banner>
      ) : (
        <>
          <P style={{ color: colors.text, fontWeight: '700' }}>{t('onb.emailLabel')}</P>
          <EmailSignIn onSignedIn={onSignedIn} />
          <GoogleSignInButton onCredential={onGoogle} />
          {showErrors ? <Banner tone="danger">{t('onb.needEmail')}</Banner> : null}
        </>
      )}
      <View style={{ marginTop: space(4), marginBottom: space(3) }}>
        <CountryPicker label={t('contacts.country')} value={phoneCountry || DEFAULT_COUNTRY} onChange={onPhoneCountry} showName />
      </View>
      <Field
        label={t('onb.yourPhone')}
        value={phone}
        onChangeText={onPhone}
        onBlur={() => setPhoneTouched(true)}
        placeholder={phoneCountry === 'NG' ? '0803 123 4567' : undefined}
        keyboardType="phone-pad"
        autoComplete="tel"
        error={(showErrors || phoneTouched) && !phoneOk ? t('onb.phoneError') : undefined}
        hint={t('onb.phoneHint')}
      />
    </View>
  );
}
