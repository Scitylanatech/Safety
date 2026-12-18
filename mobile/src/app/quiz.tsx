import { useState } from 'react';
import { HideScreenButton } from '@/components/QuizCover';
import { QuizPlayer } from '@/components/QuizPlayer';
import { Banner, Button, Card, Field, H2, P, Screen } from '@/components/ui';
import { useT } from '@/i18n';
import { suggestGame } from '@/lib/api';
import { useApp } from '@/state/AppStore';
import { space } from '@/theme';

export default function QuizScreen() {
  const t = useT();
  const app = useApp();
  const [idea, setIdea] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'warn'; text: string }>();

  const send = async () => {
    const text = idea.trim();
    if (text.length < 3) return;
    setBusy(true);
    setMsg(undefined);
    try {
      await suggestGame(text, app.profile.name);
      setIdea('');
      setMsg({ tone: 'success', text: t('quiz.suggestThanks') });
    } catch {
      setMsg({ tone: 'warn', text: t('quiz.suggestError') });
    }
    setBusy(false);
  };

  return (
    <Screen>
      <P muted>{t('quiz.intro')}</P>
      <Card style={{ gap: space(3) }}>
        <QuizPlayer />
      </Card>

      <Card style={{ gap: space(2) }}>
        <H2>💡 {t('quiz.suggestTitle')}</H2>
        <P muted>{t('quiz.suggestSub')}</P>
        <Field label={t('quiz.suggestLabel')} value={idea} onChangeText={setIdea} placeholder={t('quiz.suggestPlaceholder')} multiline maxLength={500} />
        <Button title={t('quiz.suggestSend')} variant="secondary" onPress={send} loading={busy} disabled={idea.trim().length < 3} />
        {msg ? <Banner tone={msg.tone}>{msg.text}</Banner> : null}
      </Card>

      <HideScreenButton />
    </Screen>
  );
}
