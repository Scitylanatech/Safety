import { useEffect, useState } from 'react';
import { AppState, Linking, Text } from 'react-native';
import { Button, Card, H2, P } from '@/components/ui';
import { useT } from '@/i18n';
import { askBackgroundLocation, backgroundLocationSupported, hasBackgroundLocation } from '@/lib/backgroundLocation';
import { colors, space } from '@/theme';

/**
 * Settings card (Android and iOS apps only, hidden on the web): whether live location keeps going when
 * SafeNg is closed, and a button to turn it on.
 */
export function BackgroundLocationCard() {
  const t = useT();
  const [on, setOn] = useState<boolean | undefined>(undefined);
  const [declined, setDeclined] = useState(false);

  useEffect(() => {
    if (!backgroundLocationSupported) return;
    const check = () => hasBackgroundLocation().then(setOn);
    check();
    // Back from the phone's settings: show the new state.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, []);

  if (!backgroundLocationSupported || on === undefined) return null;

  const turnOn = async () => {
    const ok = await askBackgroundLocation({ title: t('bg.askTitle'), body: t('bg.askBody'), allow: t('bg.allow'), notNow: t('bg.notNow') });
    setOn(ok);
    setDeclined(!ok);
  };

  return (
    <Card style={{ gap: space(2) }}>
      <H2>📡 {t('bg.cardTitle')}</H2>
      <P muted>{t('bg.cardBody')}</P>
      <Text style={{ color: on ? colors.mint : colors.amber, fontWeight: '700' }}>{on ? t('bg.on') : t('bg.off')}</Text>
      {!on && <Button title={t('bg.turnOn')} onPress={turnOn} />}
      {!on && declined && (
        <>
          <P muted>{t('bg.settingsHint')}</P>
          <Button title={t('bg.openSettings')} variant="secondary" onPress={() => Linking.openSettings()} />
        </>
      )}
    </Card>
  );
}
