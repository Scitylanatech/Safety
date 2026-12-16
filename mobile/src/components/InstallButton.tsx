import { useState } from 'react';
import { Text, View } from 'react-native';
import { useT } from '@/i18n';
import { useInstall } from '@/lib/install';
import { colors, space } from '@/theme';
import { Banner, Button, Card, H2, P } from './ui';

/**
 * "Install SafeNg app" for the web version. Android/desktop Chrome: opens the browser's install dialog.
 * iPhone (and browsers without a dialog): shows the Add to Home Screen steps. Hidden once installed.
 */
export function InstallButton({ card = false }: { card?: boolean }) {
  const t = useT();
  const install = useInstall();
  const [steps, setSteps] = useState(false);
  const [done, setDone] = useState(false);

  if (done) return <Banner tone="success">{t('install.installed')}</Banner>;
  if (install.installed) return null;

  const onPress = async () => {
    if (install.canPrompt) setDone(await install.prompt());
    else setSteps((v) => !v);
  };

  const button = <Button title={steps ? t('install.hide') : t('install.button')} variant={card ? 'primary' : 'secondary'} onPress={onPress} />;
  const howTo = steps ? <Steps device={install.device} /> : null;

  if (!card) {
    return (
      <View style={{ gap: space(3) }}>
        {button}
        {howTo}
      </View>
    );
  }
  return (
    <Card style={{ gap: space(2) }}>
      <H2>{t('install.title')}</H2>
      <P muted>{t('install.body')}</P>
      {button}
      {howTo}
    </Card>
  );
}

function Steps({ device }: { device: 'ios' | 'android' | 'desktop' }) {
  const t = useT();
  if (device === 'desktop') return <P muted>{t('install.desktop')}</P>;
  const ios = device === 'ios';
  const lines = ios ? [t('install.ios1'), t('install.ios2'), t('install.ios3')] : [t('install.android1'), t('install.android2'), t('install.android3')];
  return (
    <View style={{ gap: space(2), backgroundColor: colors.surfaceAlt, borderRadius: 12, padding: space(4) }}>
      <Text style={{ color: colors.text, fontWeight: '700', fontSize: 16 }}>{ios ? t('install.iosTitle') : t('install.androidTitle')}</Text>
      {lines.map((line, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: space(3) }}>
          <Text style={{ color: colors.onMint, backgroundColor: colors.mint, width: 24, height: 24, borderRadius: 12, textAlign: 'center', lineHeight: 24, fontWeight: '800', overflow: 'hidden' }}>
            {i + 1}
          </Text>
          <Text style={{ color: colors.text, flex: 1, fontSize: 15, lineHeight: 22 }}>{line}</Text>
        </View>
      ))}
      {ios ? <Text style={{ color: colors.muted, fontSize: 13 }}>{t('install.iosSafari')}</Text> : null}
    </View>
  );
}
