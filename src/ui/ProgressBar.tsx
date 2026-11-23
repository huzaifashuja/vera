import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { color, dur, ease, radius } from '../theme';
import { useReduceMotion } from './useReduceMotion';

type Props = {
  /** 0 to 1. */
  progress: number;
  accessibilityLabel: string;
  /** Accessible value text, for example "40 percent". */
  valueText?: string;
};

const BAR = 8;

/** Forest progress bar. The fill is full width and scaled on the transform thread. */
export function ProgressBar({ progress, accessibilityLabel, valueText }: Props) {
  const reduce = useReduceMotion();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const value = useRef(new Animated.Value(clamped)).current;
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (reduce) {
      value.setValue(clamped);
      return;
    }
    Animated.timing(value, {
      toValue: clamped,
      duration: dur.long,
      easing: Easing.bezier(...ease.out),
      useNativeDriver: true,
    }).start();
  }, [clamped, reduce, value]);

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const translateX = value.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] });

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100), text: valueText }}
      onLayout={onLayout}
      style={styles.track}
    >
      <Animated.View style={[styles.fill, { transform: [{ translateX }] }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: BAR, borderRadius: radius.pill, backgroundColor: color.paper3, overflow: 'hidden' },
  fill: { ...StyleSheet.absoluteFill, backgroundColor: color.primary, borderRadius: radius.pill },
});
