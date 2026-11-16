import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, dur, font, hitTarget, leading, radius, shadow, space, text, tracking } from '../theme';
import { Button } from './Button';
import { useReduceMotion } from './useReduceMotion';

type Props = {
  visible: boolean;
  title: string;
  /** The button at the foot, such as "Got it". */
  closeLabel: string;
  /** What a screen reader says for the dimmed area behind, which also closes the sheet. */
  closeA11y: string;
  onClose: () => void;
  children: ReactNode;
};

/**
 * A bottom sheet over the whole screen for a short explanation: a title, scrolling content and
 * one button to close. Tapping the dimmed area or Android back closes it too. It slides up,
 * or simply appears with reduce motion on.
 */
export function InfoSheet({ visible, title, closeLabel, closeA11y, onClose, children }: Props) {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable
          style={[StyleSheet.absoluteFill, styles.scrim]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={closeA11y}
        />
        <Animated.View
          entering={reduce ? undefined : SlideInDown.duration(dur.long)}
          style={[styles.sheet, { paddingBottom: insets.bottom + space.md }]}
          accessibilityViewIsModal
        >
          <View style={styles.handle} />
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
          <Button label={closeLabel} onPress={onClose} style={styles.close} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { backgroundColor: color.scrim },
  sheet: {
    maxHeight: '88%',
    backgroundColor: color.paper,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    paddingHorizontal: space.md,
    paddingTop: space.xs,
    gap: space.sm,
    ...shadow.lift,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: radius.pill, backgroundColor: color.rule, marginBottom: space.xs },
  title: { fontFamily: font.display, fontSize: text.xl, lineHeight: leading.xl, letterSpacing: tracking.head, color: color.ink },
  scroll: { flexGrow: 0 },
  content: { gap: space.md, paddingBottom: space.xs },
  close: { minHeight: hitTarget + space.xs },
});
