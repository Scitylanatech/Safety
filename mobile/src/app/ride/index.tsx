import { VoiceStatus } from '@/components/VoiceStatus';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import { CollapsedPhotos } from '@/components/CollapsedPhotos';
import { StampedPhoto } from '@/components/MediaImage';
import { HideScreenButton } from '@/components/QuizCover';
import { QuizCard } from '@/components/QuizPlayer';
import { Banner, Button, Card, H2, P, Screen, Toggle } from '@/components/ui';
import { useT, type T } from '@/i18n';
import { endRideOnServer } from '@/lib/api';
import { syncRide } from '@/lib/rideUpload';
import { openSmsComposer } from '@/lib/sos';
import { formatTime, mapsLink } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

function confirm(t: T, title: string, message: string, ok: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [{ text: t('common.cancel'), style: 'cancel' }, { text: ok, onPress: onOk }]);
}

export default function RideScreen() {
  const app = useApp();
  const t = useT();
  const { ride } = app;
  const [retrying, setRetrying] = useState(false);

  if (!ride) {
    return (
      <Screen>
        <H2>{t('ride.noneTitle')}</H2>
        <P muted>{t('ride.noneBody')}</P>
        <Button title={t('home.startRide')} onPress={() => router.push('/ride/new')} />
      </Screen>
    );
  }

  const active = !ride.endedAt;

  return (
    <Screen>
      <Banner tone="success">{t('ride.locked')}</Banner>
      {active ? <HideScreenButton /> : null}

      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <H2>{active ? t('ride.current') : t('ride.last')}</H2>
          <Text style={{ color: active ? colors.mint : colors.muted, fontWeight: '700' }}>{active ? t('common.active') : t('ride.ended')}</Text>
        </View>
        <P muted>
          {t('ride.started', { time: formatTime(ride.createdAt) })}
          {ride.endedAt ? t('ride.endedAt', { time: formatTime(ride.endedAt) }) : ''}
        </P>
        {ride.plate ? <P>{t('ride.plate', { plate: ride.plate })}</P> : null}
        {ride.notes ? <P>{ride.notes}</P> : null}
        {ride.startLocation ? <P muted>{t('ride.pickup', { place: ride.startLocation.address ?? mapsLink(ride.startLocation) })}</P> : null}
      </Card>

      <CollapsedPhotos count={ride.photos.length}>
        {ride.photos.map((p) => (
          <StampedPhoto key={p.kind} uri={p.uri} label={p.label} takenAt={p.takenAt} location={p.location} />
        ))}
      </CollapsedPhotos>

      <Card>
        {ride.serverId ? (
          <>
            <P muted>{t('ride.backedUp')}</P>
            {active ? <P style={{ color: colors.mint, fontWeight: '600' }}>{t('live.on')}</P> : null}
          </>
        ) : ride.uploadError ? (
          <>
            <P style={{ color: colors.amber }}>{t('ride.notBackedUp', { error: ride.uploadError })}</P>
            <Button
              title={t('ride.retry')}
              variant="secondary"
              loading={retrying}
              onPress={async () => {
                setRetrying(true);
                await syncRide(ride, app.profile.name, app.contacts, false, app.updateRide);
                setRetrying(false);
              }}
              style={{ marginTop: space(2) }}
            />
          </>
        ) : (
          <P muted>{t('ride.uploading')}</P>
        )}
        {ride.shareUrl ? (
          <Button
            title={t('ride.textLink')}
            variant="secondary"
            style={{ marginTop: space(3) }}
            onPress={() =>
              openSmsComposer(
                app.contacts.map((c) => c.phone),
                ride.plate ? t('ride.shareTextPlate', { plate: ride.plate, url: ride.shareUrl! }) : t('ride.shareText', { url: ride.shareUrl! }),
              )
            }
          />
        ) : null}
      </Card>

      {active ? (
        <Card>
          <Toggle
            label={t('ride.listen', { word: app.profile.codeWord })}
            hint={
              Platform.OS === 'web' ? t('ride.listenWeb') : t('ride.listenNative')
            }
            value={ride.listening}
            onChange={(v) => app.updateRide({ listening: v })}
          />
          {ride.listening ? <VoiceStatus /> : null}
          <Button title={t('ride.arrived')} variant="success" onPress={() => {
            if (ride.serverId) endRideOnServer(ride.serverId).catch(() => {});
            app.updateRide({ endedAt: Date.now(), listening: false });
          }} />
        </Card>
      ) : null}

      <QuizCard />

      <Button
        title={t('ride.new')}
        onPress={() =>
          confirm(
            t,
            t('ride.newConfirmTitle'),
            t('ride.newConfirmBody'),
            t('common.continue'),
            () => router.push('/ride/new'),
          )
        }
      />
    </Screen>
  );
}
