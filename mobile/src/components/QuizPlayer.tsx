import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Card, H2, P } from '@/components/ui';
import { useT } from '@/i18n';
import { newRound, QUIZ_IDS, ROUND_SIZE, type Question, type QuizId } from '@/lib/quiz';
import { useApp } from '@/state/AppStore';
import { colors, radius, space } from '@/theme';

const ICON: Record<QuizId, string> = { words: '📖', maths: '🔢', history: '🏛️' };

/** Pick a quiz, play 5 shuffled questions, keep the best score. Used on its own page, in cards and as a cover screen. */
export function QuizPlayer() {
  const t = useT();
  const app = useApp();
  const best = app.profile.quizBest ?? {};
  const [quiz, setQuiz] = useState<QuizId>();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number>();
  const [score, setScore] = useState(0);
  const [result, setResult] = useState<{ score: number; newBest: boolean }>();

  const start = (id: QuizId) => {
    setQuiz(id);
    setQuestions(newRound(id));
    setIndex(0);
    setPicked(undefined);
    setScore(0);
    setResult(undefined);
  };

  const choose = (i: number) => {
    if (picked !== undefined) return;
    setPicked(i);
    if (i === questions[index].answer) setScore((s) => s + 1);
  };

  const next = () => {
    if (index + 1 < questions.length) {
      setIndex(index + 1);
      setPicked(undefined);
      return;
    }
    // Round over: keep the best score for this quiz.
    const prev = best[quiz!];
    const newBest = !prev || score > prev.best;
    app.setProfile({
      quizBest: {
        ...best,
        [quiz!]: { best: newBest ? score : prev!.best, at: newBest ? Date.now() : prev!.at, plays: (prev?.plays ?? 0) + 1 },
      },
    });
    setResult({ score, newBest: newBest && score > 0 });
  };

  const bestLabel = (id: QuizId) => {
    const b = best[id];
    return b ? t('quiz.best', { score: b.best, total: ROUND_SIZE }) : t('quiz.noBest');
  };

  // --- pick a quiz ---
  if (!quiz) {
    return (
      <View style={{ gap: space(2) }}>
        {QUIZ_IDS.map((id) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={t(`quiz.${id}`)}
            onPress={() => start(id)}
            style={({ pressed }) => [row, pressed && { opacity: 0.8 }]}
          >
            <Text style={{ fontSize: 26 }}>{ICON[id]}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{t(`quiz.${id}`)}</Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>{t(`quiz.${id}Sub`)}</Text>
            </View>
            <Text style={{ color: best[id] ? colors.mint : colors.muted, fontWeight: '700', fontSize: 13 }}>{bestLabel(id)}</Text>
          </Pressable>
        ))}
      </View>
    );
  }

  // --- round finished ---
  if (result) {
    return (
      <View style={{ gap: space(3), alignItems: 'stretch' }}>
        <Text style={{ fontSize: 44, textAlign: 'center' }}>{result.score >= 4 ? '🏆' : result.score >= 2 ? '👏' : '💪'}</Text>
        <Text style={{ color: colors.text, fontSize: 28, fontWeight: '800', textAlign: 'center' }}>
          {t('quiz.score', { score: result.score, total: ROUND_SIZE })}
        </Text>
        {result.newBest ? <Text style={{ color: colors.mint, fontWeight: '800', textAlign: 'center' }}>{t('quiz.newBest')}</Text> : null}
        <P muted style={{ textAlign: 'center' }}>{bestLabel(quiz)}</P>
        <Button title={t('quiz.retry')} onPress={() => start(quiz)} />
        <Button title={t('quiz.other')} variant="ghost" onPress={() => setQuiz(undefined)} />
      </View>
    );
  }

  // --- playing ---
  const q = questions[index];
  const answered = picked !== undefined;
  return (
    <View style={{ gap: space(3) }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable accessibilityRole="button" onPress={() => setQuiz(undefined)} hitSlop={8}>
          <Text style={{ color: colors.muted, fontWeight: '700' }}>‹ {t(`quiz.${quiz}`)}</Text>
        </Pressable>
        <Text style={{ color: colors.muted, fontWeight: '700', fontSize: 13 }}>{bestLabel(quiz)}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: space(1) }}>
        {questions.map((_, i) => (
          <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < index || (i === index && answered) ? colors.mint : colors.border }} />
        ))}
      </View>
      <Text style={{ color: colors.muted, fontSize: 13 }}>
        {t('quiz.progress', { n: index + 1, total: ROUND_SIZE })}
        {quiz === 'words' ? ` · ${t('quiz.whatMeans')}` : ''}
      </Text>
      <Text style={{ color: colors.text, fontSize: quiz === 'history' ? 19 : 26, fontWeight: '800' }}>{q.prompt}</Text>
      {q.options.map((o, i) => {
        const right = answered && i === q.answer;
        const wrong = answered && i === picked && i !== q.answer;
        return (
          <Pressable
            key={i}
            accessibilityRole="button"
            onPress={() => choose(i)}
            style={({ pressed }) => [
              option,
              right && { borderColor: colors.green, backgroundColor: colors.green + '33' },
              wrong && { borderColor: colors.red, backgroundColor: colors.red + '33' },
              answered && !right && !wrong && { opacity: 0.55 },
              pressed && !answered && { opacity: 0.8 },
            ]}
          >
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600', flex: 1 }}>{o}</Text>
            {right ? <Text style={{ color: colors.green, fontWeight: '800' }}>✓</Text> : wrong ? <Text style={{ color: colors.red, fontWeight: '800' }}>✗</Text> : null}
          </Pressable>
        );
      })}
      {answered ? (
        <>
          <Text style={{ color: picked === q.answer ? colors.green : colors.amber, fontWeight: '700' }}>
            {picked === q.answer ? t('quiz.right') : t('quiz.wrong', { answer: q.options[q.answer] })}
          </Text>
          <Button title={index + 1 < questions.length ? t('quiz.next') : t('quiz.finish')} onPress={next} />
        </>
      ) : null}
    </View>
  );
}

/** A "Brain break" card for busy pages (safety watch, ride). It can be closed and opened again. */
export function QuizCard() {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <Card onPress={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
        <Text style={{ fontSize: 26 }}>🧠</Text>
        <View style={{ flex: 1 }}>
          <H2>{t('quiz.title')}</H2>
          <P muted>{t('quiz.cardSub')}</P>
        </View>
        <Text style={{ color: colors.mint, fontWeight: '700' }}>{t('quiz.play')}</Text>
      </Card>
    );
  return (
    <Card style={{ gap: space(3) }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <H2>🧠 {t('quiz.title')}</H2>
        <Pressable accessibilityRole="button" accessibilityLabel={t('quiz.close')} onPress={() => setOpen(false)} hitSlop={10}>
          <Text style={{ color: colors.muted, fontSize: 15, fontWeight: '700' }}>{t('quiz.close')} ✕</Text>
        </Pressable>
      </View>
      <QuizPlayer />
    </Card>
  );
}

const row = {
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: space(3),
  padding: space(3),
  borderRadius: radius.md,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surfaceAlt,
};
const option = {
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  minHeight: 52,
  paddingHorizontal: space(4),
  paddingVertical: space(3),
  borderRadius: radius.md,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surfaceAlt,
};
