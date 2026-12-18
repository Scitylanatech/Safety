import { router } from 'expo-router';
import { Platform, Share } from 'react-native';
import { DownloadGuide } from '@/components/DownloadGuide';
import { Banner, Button, Card, H2, P, Screen } from '@/components/ui';
import { useT } from '@/i18n';
import { useInstall } from '@/lib/install';
import { useState } from 'react';
import { space } from '@/theme';

const LINK = 'https://www.safeng.ai/download';

/** www.safeng.ai/download: the guide to download SafeNg, open to anyone (no setup needed), easy to share. */
export default function DownloadScreen() {
  const t = useT();
  const install = useInstall();
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const text = `${t('guide.shareText')} ${LINK}`;
    try {
      if (Platform.OS === 'web' && navigator.share) await navigator.share({ text, url: LINK });
      else if (Platform.OS === 'web') {
        await navigator.clipboard.writeText(LINK);
        setCopied(true);
      } else await Share.share({ message: text });
    } catch {
      // closed the share sheet
    }
  };

  return (
    <Screen>
      <P muted>{t('guide.intro')}</P>
      {install.installed ? <Banner tone="success">{t('install.installed')}</Banner> : null}
      {done ? <Banner tone="success">{t('install.installed')}</Banner> : null}
      {!install.installed && install.canPrompt && !done ? (
        <Button title={t('install.button')} onPress={async () => setDone(await install.prompt())} />
      ) : null}

      <Card style={{ gap: space(3) }}>
        <H2>{t('guide.title')}</H2>
        <DownloadGuide />
      </Card>

      <Card style={{ gap: space(2) }}>
        <H2>{t('guide.afterTitle')}</H2>
        <P muted>{t('guide.after')}</P>
      </Card>

      <Button title={copied ? t('guide.copied') : t('guide.share')} variant="secondary" onPress={share} />
      <Button title={t('guide.openApp')} variant="ghost" onPress={() => router.replace('/')} />
    </Screen>
  );
}
