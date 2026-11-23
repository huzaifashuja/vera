import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { color, dur, ease } from '../theme';
import { useReduceMotion } from './useReduceMotion';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

let next = 0;

type Props = {
  /** 0 to 1. */
  progress: number;
  size?: number;
  stroke?: number;
  track?: string;
  /** Solid colour, or omit for the sage gradient (reads on white cards and on the dark hero). */
  fill?: string;
  children?: ReactNode;
  accessibilityLabel?: string;
};

/**
 * Circular progress with a light-sage to sage gradient arc. Children sit in the middle.
 * Without an accessibilityLabel the ring is decoration and its parent should describe it.
 */
export function ProgressRing({ progress, size = 72, stroke = 7, track = color.paper3, fill, children, accessibilityLabel }: Props) {
  const reduce = useReduceMotion();
  // Each ring gets its own gradient id so two rings on one screen never share a definition.
  const [gradientId] = useState(() => `ring${next++}`);
  const labelled = !!accessibilityLabel;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const value = useRef(new Animated.Value(clamped)).current;

  useEffect(() => {
    if (reduce) {
      value.setValue(clamped);
      return;
    }
    Animated.timing(value, {
      toValue: clamped,
      duration: dur.long,
      easing: Easing.bezier(...ease.out),
      useNativeDriver: false,
    }).start();
  }, [clamped, reduce, value]);

  const offset = value.interpolate({ inputRange: [0, 1], outputRange: [c, 0] });

  return (
    <View
      accessible={labelled}
      accessibilityRole={labelled ? 'progressbar' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={labelled ? { min: 0, max: 100, now: Math.round(clamped * 100) } : undefined}
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={color.primaryGlow} />
            <Stop offset="1" stopColor={color.sage} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={fill ?? `url(#${gradientId})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
