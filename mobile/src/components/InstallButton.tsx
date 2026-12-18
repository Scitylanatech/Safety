import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { DownloadGuide } from './DownloadGuide';
import { useT } from '@/i18n';
import { useInstall } from '@/lib/install';
import { colors, space } from '@/theme';
import { Banner, Button, Card, H2, P } from './ui';

/**
 * "Download SafeNg app" for the web version. Android/desktop Chrome: opens the browser's install dialog.
 * Otherwise (iPhone, or before Chrome offers it): shows the step-by-step guide for this phone and browser. Hidden once installed.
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
  // The full guide is always one tap away, even where Chrome opens its own install box.
  const guideLink = (
    <Pressable accessibilityRole="link" onPress={() => router.push('/download')} hitSlop={8} style={{ alignSelf: 'center' }}>
      <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('guide.full')} ›</Text>
    </Pressable>
  );
  const howTo = (
    <>
      {steps ? <DownloadGuide /> : null}
      {guideLink}
    </>
  );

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
