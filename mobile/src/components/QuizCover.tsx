import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { QuizPlayer } from '@/components/QuizPlayer';
import { useT } from '@/i18n';
import { colors, radius, space } from '@/theme';

/**
 * "Hide this screen": covers the safety watch or ride page with a plain quiz that shows no SafeNg name,
 * so someone glancing at the phone sees a game. The watch or ride keeps running underneath.
 */
export function HideScreenButton() {
  const t = useT();
  const [hidden, setHidden] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setHidden(true)}
        style={({ pressed }) => [
          { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(2), minHeight: 44, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' },
          pressed && { opacity: 0.8 },
        ]}
      >
        <Text style={{ fontSize: 16 }}>🙈</Text>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{t('quiz.hide')}</Text>
      </Pressable>
      <QuizCover visible={hidden} onClose={() => setHidden(false)} />
    </>
  );
}

/** A plain full-screen quiz with no SafeNg name: whatever is underneath keeps running. */
export function QuizCover({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space(4), paddingVertical: space(3), borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800' }}>{t('quiz.coverTitle')}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('quiz.done')} onPress={onClose} hitSlop={12}>
            <Text style={{ color: colors.muted, fontWeight: '700' }}>{t('quiz.done')}</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: space(4), width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          <QuizPlayer />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
