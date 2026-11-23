import { useRef, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, type AccessibilityRole, type StyleProp, type ViewStyle } from 'react-native';

import { color, dur, radius, shadow, space } from '../theme';
import { useReduceMotion } from './useReduceMotion';

export type CardTone = 'surface' | 'night' | 'primary' | 'accent' | 'sunk';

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
  /** Fill the parent's height (tiles in a row of a grid stay the same height). */
  fill?: boolean;
  style?: StyleProp<ViewStyle>;
};

const toneStyle: Record<CardTone, ViewStyle> = {
  surface: { backgroundColor: color.surface },
  night: { backgroundColor: color.night },
  primary: { backgroundColor: color.primary },
  accent: { backgroundColor: color.accentSoft },
  sunk: { backgroundColor: color.surfaceSunk },
};

/** A rounded card on linen. Tappable cards press down slightly; non-tappable ones are plain views. */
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
  fill,
  style,
}: Props) {
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const base: StyleProp<ViewStyle> = [
    styles.card,
    toneStyle[tone],
    !flat && tone !== 'sunk' && shadow.card,
    { padding: pad },
    fill && styles.fill,
    style,
  ];

  if (!onPress && !onLongPress) return <View style={base}>{children}</View>;

  const to = (v: number) => {
    if (reduce) return;
    Animated.timing(scale, { toValue: v, duration: dur.micro, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  };

  return (
    <Animated.View style={[fill && styles.fill, { transform: [{ scale }] }]}>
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
  fill: { flex: 1 },
  clip: { overflow: 'hidden' },
});
