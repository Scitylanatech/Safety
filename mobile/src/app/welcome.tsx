import { router } from 'expo-router';
import { LegalLinks } from '@/components/LegalLinks';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Linking, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { InstallButton } from '@/components/InstallButton';
import { CONTACT_EMAIL } from '@/lib/contact';
import { Button } from '@/components/ui';
import { useT, type Key } from '@/i18n';
import { colors, radius, space } from '@/theme';

const native = Platform.OS !== 'web';

// One flash card per statistic. Figures and sources are in the translations (stat.*).
const STATS: { id: string; accent: string }[] = [
  { id: 'world', accent: colors.red },
  { id: 'africa', accent: colors.amber },
  { id: 'asia', accent: '#F670C7' },
  { id: 'europe', accent: '#B692F6' },
  { id: 'namerica', accent: '#53B1FD' },
  { id: 'samerica', accent: colors.mint },
  { id: 'oceania', accent: '#FDB022' },
];
const CARD_MS = 4500;

// Example situations for the About section (texts in case.<id>.*). Illustrations, not real users.
const CASES: { id: string; icon: string; accent: string }[] = [
  { id: 'onechance', icon: '🚌', accent: colors.red },
  { id: 'assault', icon: '🛡️', accent: '#F670C7' },
  { id: 'roadrage', icon: '🚗', accent: colors.amber },
  { id: 'kidnap', icon: '📍', accent: '#B692F6' },
  { id: 'ride', icon: '🚕', accent: '#53B1FD' },
  { id: 'report', icon: '⚠️', accent: colors.mint },
];

/** Landing page before sign-up: animated logo, then the statistics as flash cards, then the call to action. */
export default function Welcome() {
  const t = useT();
  const { height } = useWindowDimensions();
  const logo = useRef(new Animated.Value(0)).current; // 0 → 1: mark pops in
  const name = useRef(new Animated.Value(0)).current; // wordmark slides up
  const tagline = useRef(new Animated.Value(0)).current;
  const reveal = useRef(new Animated.Value(0)).current; // logo moves up, cards and button appear
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          [logo, name, tagline, reveal].forEach((v) => v.setValue(1));
          setRevealed(true);
          return;
        }
        Animated.sequence([
          Animated.spring(logo, { toValue: 1, friction: 5, tension: 60, useNativeDriver: native }),
          Animated.timing(name, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
          Animated.timing(tagline, { toValue: 1, duration: 500, useNativeDriver: native }),
          Animated.delay(900),
          Animated.timing(reveal, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.cubic), useNativeDriver: native }),
        ]).start(() => !cancelled && setRevealed(true));
      });
    return () => {
      cancelled = true;
    };
  }, [logo, name, tagline, reveal]);

  // Start centred on screen, then glide to the top once the cards appear.
  const introOffset = height * 0.22;

  return (
    <SafeAreaView style={st.safe} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={st.page} bounces={false}>
        <Animated.View
          style={[
            st.brand,
            {
              transform: [
                { translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [introOffset, 0] }) },
                { scale: reveal.interpolate({ inputRange: [0, 1], outputRange: [1, 0.72] }) },
              ],
            },
          ]}
        >
          <Animated.Image
            source={require('../../assets/mark-large.png')}
            style={[
              st.mark,
              {
                opacity: logo,
                transform: [
                  { scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
                  { rotate: logo.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '0deg'] }) },
                ],
              },
            ]}
            accessibilityLabel="SafeNg"
          />
          <Animated.View style={{ opacity: name, transform: [{ translateY: name.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>
            <Image source={require('../../assets/wordmark.png')} style={st.wordmark} resizeMode="contain" accessible={false} />
          </Animated.View>
          <Animated.Text style={[st.tagline, { opacity: tagline }]}>{t('welcome.tagline')}</Animated.Text>
        </Animated.View>

        <Animated.View
          style={[st.rest, { opacity: reveal, transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }]}
          pointerEvents={revealed ? 'auto' : 'none'}
        >
          <Text style={st.statsTitle}>{t('welcome.statsTitle')}</Text>
          <FlashCards running={revealed} />
          <Button title={t('welcome.cta')} onPress={() => router.push('/signup')} style={{ marginTop: space(5) }} />
          <Text style={st.small}>{t('welcome.haveAccount')}</Text>
          <Text accessibilityRole="link" onPress={() => router.push('/login')} style={st.login}>
            {t('login.link')}
          </Text>
          <View style={{ marginTop: space(4) }}>
            <InstallButton />
          </View>
          <About />
          <Text style={st.sources}>{t('welcome.sources')}</Text>
          <Text
            accessibilityRole="link"
            onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)}
            style={{ color: colors.mint, fontSize: 13, fontWeight: '600', textAlign: 'center', marginTop: space(3) }}
          >
            {t('welcome.contact', { email: CONTACT_EMAIL })}
          </Text>
          <LegalLinks style={{ marginTop: space(2) }} />
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** About SafeNg: who we are, then example situations showing how the features help. */
function About() {
  const t = useT();
  return (
    <View style={st.about} accessibilityRole="summary">
      <Text style={st.aboutTitle} accessibilityRole="header">{t('about.title')}</Text>
      <Text style={st.aboutBody}>{t('about.body')}</Text>
      <Text style={st.mission}>{t('about.mission')}</Text>
      <Text style={[st.aboutTitle, { marginTop: space(6) }]} accessibilityRole="header">{t('cases.title')}</Text>
      <Text style={st.caseNote}>{t('cases.note')}</Text>
      {CASES.map((c) => {
        const k = (f: string) => `case.${c.id}.${f}` as Key;
        return (
          <View key={c.id} style={[st.case, { borderLeftColor: c.accent }]}>
            <View style={st.caseHead}>
              <Text style={st.caseIcon} accessible={false}>{c.icon}</Text>
              <Text style={[st.caseLabel, { color: c.accent }]}>{t(k('label'))}</Text>
            </View>
            <Text style={st.caseTitle}>{t(k('title'))}</Text>
            <Text style={st.caseText}>{t(k('text'))}</Text>
            <Text style={st.caseFeature}>{t(k('feature'))}</Text>
          </View>
        );
      })}
      <Button title={t('welcome.cta')} onPress={() => router.push('/signup')} style={{ marginTop: space(4) }} />
    </View>
  );
}

/** A deck of flash cards: one statistic at a time. Advances on its own; swipe or tap to move. */
function FlashCards({ running }: { running: boolean }) {
  const t = useT();
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width - space(8), 480);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const flip = useRef(new Animated.Value(0)).current; // 0: card shown; 1: card flipped away
  const busy = useRef(false);

  const go = (step: number) => {
    if (busy.current) return;
    busy.current = true;
    Animated.timing(flip, { toValue: 1, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver: native }).start(() => {
      setIndex((i) => (i + step + STATS.length) % STATS.length);
      flip.setValue(-1);
      Animated.timing(flip, { toValue: 0, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start(() => {
        busy.current = false;
      });
    });
  };
  const goRef = useRef(go);
  goRef.current = go;

  // Auto-advance, unless the person is interacting.
  useEffect(() => {
    if (!running || paused) return;
    const timer = setInterval(() => goRef.current(1), CARD_MS);
    return () => clearInterval(timer);
  }, [running, paused, index]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => setPaused(true),
      onPanResponderRelease: (_e, g) => {
        if (g.dx < -40) goRef.current(1);
        else if (g.dx > 40) goRef.current(-1);
        setTimeout(() => setPaused(false), CARD_MS);
      },
      onPanResponderTerminate: () => setPaused(false),
    }),
  ).current;

  const stat = STATS[index];
  const k = (field: string) => `stat.${stat.id}.${field}` as Key;
  // Flip like a card: turn away to one side, the next one turns in from the other.
  const rotateY = flip.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-75deg', '0deg', '75deg'] });
  const opacity = flip.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] });

  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: cardWidth }}>
        {/* the next card peeking out underneath, so it reads as a deck */}
        <View style={[st.card, st.under, { width: cardWidth }]} />
        <Animated.View {...pan.panHandlers} style={{ opacity, transform: [{ perspective: 900 }, { rotateY }] }}>
          <Pressable
            onPress={() => go(1)}
            style={[st.card, { width: cardWidth, borderTopColor: stat.accent }]}
            accessibilityRole="button"
            accessibilityHint={t('welcome.swipe')}
          >
            <Text style={[st.cardLabel, { color: stat.accent }]}>{t(k('label'))}</Text>
            <Text style={st.cardValue}>{t(k('value'))}</Text>
            <Text style={st.cardText}>{t(k('text'))}</Text>
            <Text style={st.cardSource}>{t(k('source'))}</Text>
          </Pressable>
        </Animated.View>
      </View>
      <View style={st.dots}>
        {STATS.map((s, i) => (
          <Pressable key={s.id} onPress={() => i !== index && go(i - index)} hitSlop={8} accessibilityLabel={t(`stat.${s.id}.label` as Key)}>
            <View style={[st.dot, i === index && { backgroundColor: colors.mint, width: 18 }]} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  login: { color: colors.mint, fontSize: 15, fontWeight: '700', textAlign: 'center', marginTop: space(4) },
  safe: { flex: 1, backgroundColor: colors.bg },
  page: { flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: space(4), paddingTop: space(6), paddingBottom: space(8) },
  brand: { alignItems: 'center' },
  mark: { width: 120, height: 120 },
  wordmark: { width: 200, height: 60, marginTop: space(2) },
  tagline: { color: colors.text, fontSize: 18, fontWeight: '600', marginTop: space(1), textAlign: 'center' },
  rest: { marginTop: space(2) },
  statsTitle: { color: colors.muted, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, textAlign: 'center', marginBottom: space(3) },
  card: {
    minHeight: 230,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderTopWidth: 4,
    padding: space(5),
    justifyContent: 'center',
  },
  under: { position: 'absolute', top: 10, left: 8, right: 8, opacity: 0.5, transform: [{ scale: 0.96 }], backgroundColor: colors.surfaceAlt },
  cardLabel: { fontSize: 14, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  cardValue: { color: colors.text, fontSize: 48, fontWeight: '800', letterSpacing: -1, marginTop: space(2) },
  cardText: { color: colors.text, fontSize: 16, lineHeight: 23, marginTop: space(1) },
  cardSource: { color: colors.muted, fontSize: 12, marginTop: space(3) },
  dots: { flexDirection: 'row', gap: space(2), marginTop: space(4) },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  small: { color: colors.muted, fontSize: 13, textAlign: 'center', marginTop: space(2) },
  about: { marginTop: space(8), borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space(6) },
  aboutTitle: { color: colors.text, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  aboutBody: { color: colors.text, fontSize: 16, lineHeight: 24, marginTop: space(3) },
  mission: { color: colors.mint, fontSize: 16, lineHeight: 23, fontWeight: '700', marginTop: space(3) },
  caseNote: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: space(2), marginBottom: space(2) },
  case: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, borderLeftWidth: 4, padding: space(4), marginTop: space(3) },
  caseHead: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  caseIcon: { fontSize: 20 },
  caseLabel: { fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5, flexShrink: 1 },
  caseTitle: { color: colors.text, fontSize: 18, fontWeight: '700', marginTop: space(2) },
  caseText: { color: colors.text, fontSize: 15, lineHeight: 22, marginTop: space(1) },
  caseFeature: { color: colors.muted, fontSize: 12, fontWeight: '600', marginTop: space(2) },
  sources: { color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: space(4), opacity: 0.8 },
});
