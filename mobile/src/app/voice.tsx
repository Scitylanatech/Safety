import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Banner, Button, Card, Chip, Field, H2, P, Screen } from '@/components/ui';
import { speechLocale, useCodeWordListener, type ListenerStatus } from '@/hooks/useCodeWordListener';
import { SPEECH_LOCALES, useLang, useT } from '@/i18n';
import { codeWordValid, MAX_CODE_WORDS } from '@/lib/util';
import { useApp } from '@/state/AppStore';
import { colors, space } from '@/theme';

const REPEATS = [1, 2, 3];

/** Set the secret code phrase and how often to say it, and try it out without sending anything. */
export default function VoiceScreen() {
  const app = useApp();
  const t = useT();
  const lang = useLang();
  const [codeWord, setCodeWord] = useState(app.profile.codeWord);
  const [repeats, setRepeats] = useState(app.profile.codeRepeat ?? 1);
  const [testing, setTesting] = useState(false);
  const [heard, setHeard] = useState('');
  const [count, setCount] = useState(0);
  const [passed, setPassed] = useState(false);
  const [tries, setTries] = useState(0);

  const valid = codeWordValid(codeWord);
  const dirty = codeWord.trim() !== app.profile.codeWord || repeats !== (app.profile.codeRepeat ?? 1);

  const status = useCodeWordListener({
    enabled: testing && valid,
    codeWord: codeWord.trim(),
    repeats,
    locale: speechLocale(SPEECH_LOCALES[lang], app.profile.country),
    retryKey: tries,
    onHeard: (text, n) => (setHeard(text), setCount(n)),
    onDetected: () => {
      setCount(repeats);
      setPassed(true);
      setTesting(false);
    },
  });

  // Editing the phrase or repeats means the last test no longer applies.
  useEffect(() => {
    setPassed(false);
    setCount(0);
    setHeard('');
  }, [codeWord, repeats]);

  const startTest = () => {
    setPassed(false);
    setCount(0);
    setHeard('');
    setTries((n) => n + 1);
    setTesting(true);
  };

  const save = () => app.setProfile({ codeWord: codeWord.trim(), codeRepeat: repeats });

  return (
    <Screen>
      <P muted>{t('voice.intro')}</P>

      <Card style={{ gap: space(3) }}>
        <Field
          label={t('voice.phrase')}
          value={codeWord}
          onChangeText={(v) => (setCodeWord(v), setTesting(false))}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={t('voice.phrasePlaceholder')}
          error={codeWord.trim() && !valid ? t('voice.phraseError', { max: MAX_CODE_WORDS }) : undefined}
          hint={t('voice.phraseHint')}
        />
        <View style={{ gap: space(2) }}>
          <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600' }}>{t('voice.repeatLabel')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
            {REPEATS.map((n) => (
              <Chip key={n} label={t(n === 1 ? 'voice.once' : n === 2 ? 'voice.twice' : 'voice.thrice')} selected={repeats === n} onPress={() => (setRepeats(n), setTesting(false))} />
            ))}
          </View>
          <P muted>{t('voice.repeatHint')}</P>
        </View>
        <Button title={dirty ? t('voice.save') : t('voice.saved')} disabled={!valid || !dirty} onPress={save} />
      </Card>

      <Card style={{ gap: space(3) }}>
        <H2>{t('voice.testTitle')}</H2>
        <P muted>{t('voice.testBody', { phrase: codeWord.trim() || '…', times: repeats })}</P>

        {testing ? (
          <>
            <StatusLine status={status} />
            <Dots count={count} total={repeats} />
            <P>{heard ? t('voice.heard', { text: heard }) : t('voice.speakNow')}</P>
            <Button title={t('voice.stopTest')} variant="secondary" onPress={() => setTesting(false)} />
          </>
        ) : (
          <Button title={passed ? t('voice.testAgain') : t('voice.startTest')} disabled={!valid} onPress={startTest} />
        )}

        {passed ? (
          <Banner tone="success">
            {t('voice.passed', { times: repeats })}
            {dirty ? `\n${t('voice.passedSave')}` : ''}
          </Banner>
        ) : null}
        {passed && dirty ? <Button title={t('voice.save')} onPress={save} /> : null}
        {testing && (status === 'unavailable' || status === 'denied') ? <Help status={status} /> : null}
      </Card>

      <Card style={{ gap: space(2) }}>
        <H2>{t('voice.tipsTitle')}</H2>
        <P muted>{t('voice.tips')}</P>
      </Card>
    </Screen>
  );
}

function StatusLine({ status }: { status: ListenerStatus }) {
  const t = useT();
  const live = status === 'listening';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: live ? colors.red : colors.muted }} />
      <Text style={{ color: colors.text, fontWeight: '600' }}>{t(`voice.status.${status}`)}</Text>
    </View>
  );
}

function Dots({ count, total }: { count: number; total: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: space(2) }} accessibilityLabel={`${Math.min(count, total)} / ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={{
            width: 34,
            height: 34,
            borderRadius: 17,
            borderWidth: 2,
            borderColor: colors.mint,
            backgroundColor: i < count ? colors.mint : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ color: i < count ? colors.onMint : colors.mint, fontWeight: '800' }}>{i + 1}</Text>
        </View>
      ))}
    </View>
  );
}

/** Why listening didn't start, and what to do about it. */
export function Help({ status }: { status: 'unavailable' | 'denied' }) {
  const t = useT();
  const key =
    status === 'denied'
      ? Platform.OS === 'web'
        ? 'voice.help.deniedWeb'
        : 'voice.help.deniedApp'
      : Platform.OS === 'web'
        ? 'voice.help.unavailableWeb'
        : 'voice.help.unavailableApp';
  return <Banner tone="warn">{t(key)}</Banner>;
}
