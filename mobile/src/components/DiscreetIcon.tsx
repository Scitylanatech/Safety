import { useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { Card, H2, P, Toggle } from '@/components/ui';
import { useT } from '@/i18n';
import { space } from '@/theme';

const KEY = 'safeng:discreet';

const isOn = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

/** Points the page at the plain "Quiz" icon and name (or back to SafeNg's), ready for Add to Home Screen. */
function apply(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
    const set = (sel: string, attr: 'href' | 'content', value: string) => document.querySelector(sel)?.setAttribute(attr, value);
    set('link[rel="manifest"]', 'href', on ? '/manifest-discreet.json' : '/manifest.json');
    set('link[rel="apple-touch-icon"]', 'href', on ? '/apple-touch-icon-discreet.png' : '/apple-touch-icon.png');
    set('meta[name="apple-mobile-web-app-title"]', 'content', on ? 'Quiz' : 'SafeNg');
  } catch {}
}

/** Settings card: install the app with a plain "Quiz" icon so SafeNg is not obvious on the home screen. Web only. */
export function DiscreetIcon() {
  const t = useT();
  const [on, setOn] = useState(isOn);
  if (Platform.OS !== 'web') return null;
  return (
    <Card style={{ gap: space(2) }}>
      <H2>🙈 {t('discreet.title')}</H2>
      <View style={{ flexDirection: 'row', gap: space(3), alignItems: 'center' }}>
        <Image source={{ uri: on ? '/apple-touch-icon-discreet.png' : '/apple-touch-icon.png' }} style={{ width: 52, height: 52, borderRadius: 12 }} />
        <P muted style={{ flex: 1 }}>{t('discreet.body')}</P>
      </View>
      <Toggle
        label={t('discreet.toggle')}
        value={on}
        onChange={(v) => {
          apply(v);
          setOn(v);
        }}
      />
      {on ? <P muted>{t('discreet.reinstall')}</P> : null}
    </Card>
  );
}
