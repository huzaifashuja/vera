import { useRef, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, type AccessibilityRole, type StyleProp, type ViewStyle } from 'react-native';

import { color, dur, radius, shadow, space } from '../theme';
import { useReduceMotion } from './useReduceMotion';

export type CardTone = 'surface' | 'night' | 'brass' | 'rose' | 'sunk';

type Props = {
  children: ReactNode;
  tone?: CardTone;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: { expanded?: boolean; selected?: boolean; checked?: boolean; disabled?: boolean };
  disabled?: boolean;
  /** Inner padding. Default md (16). */
  pad?: number;
  flat?: boolean;
  style?: StyleProp<ViewStyle>;
};

const toneStyle: Record<CardTone, ViewStyle> = {
  surface: { backgroundColor: color.surface },
  night: { backgroundColor: color.night },
  brass: { backgroundColor: color.brass },
  rose: { backgroundColor: color.roseSoft },
  sunk: { backgroundColor: color.surfaceSunk },
};

/** A rounded card on sand. Tappable cards press down slightly; non-tappable ones are plain views. */
export function Card({
  children,
  tone = 'surface',
  onPress,
  onLongPress,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = 'button',
  accessibilityState,
  disabled,
  pad = space.md,
  flat,
  style,
}: Props) {
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const base: StyleProp<ViewStyle> = [
    styles.card,
    toneStyle[tone],
    !flat && tone !== 'sunk' && shadow.card,
    { padding: pad },
    style,
  ];

  if (!onPress && !onLongPress) return <View style={base}>{children}</View>;

  const to = (v: number) => {
    if (reduce) return;
    Animated.timing(scale, { toValue: v, duration: dur.micro, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: !!disabled, ...accessibilityState }}
        disabled={disabled}
        onPress={onPress}
        onLongPress={onLongPress}
        onPressIn={() => to(0.975)}
        onPressOut={() => to(1)}
        android_ripple={{ color: tone === 'night' ? color.nightLine : color.hairline, foreground: true }}
        style={[base, styles.clip]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card },
  clip: { overflow: 'hidden' },
});
