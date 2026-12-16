import { useState } from 'react';
import { Platform, Share } from 'react-native';
import { useT } from '@/i18n';
import { Banner, Button, Card, H2, P } from './ui';

export const SHARE_URL = 'https://www.safeng.ai';

/** Opens the phone's share sheet. Browsers without one get the link copied instead. Returns true if copied. */
export async function shareSafeNg(message: string): Promise<boolean> {
  try {
    await Share.share(Platform.OS === 'ios' ? { message, url: SHARE_URL } : { message });
    return false;
  } catch {
    // No share sheet (desktop browsers): copy the message instead.
    await globalThis.navigator?.clipboard?.writeText(message);
    return true;
  }
}

/** "Join SafeNg for a safer world" invite card. */
export function ShareCard() {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <Card>
      <H2>{t('share.title')}</H2>
      <P muted>{t('share.body')}</P>
      <Button
        title={t('share.button')}
        variant="secondary"
        style={{ marginTop: 12 }}
        onPress={async () => setCopied(await shareSafeNg(t('share.message', { url: SHARE_URL })))}
      />
      {copied ? <Banner tone="success">{t('share.copied')}</Banner> : null}
    </Card>
  );
}
