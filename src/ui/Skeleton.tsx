import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { color, radius } from '../theme';
import { useReduceMotion } from './useReduceMotion';

type Props = { width?: DimensionValue; height?: number; style?: StyleProp<ViewStyle> };

/** A placeholder in the shape of what is loading. Fades gently; static under reduced motion. */
export function Skeleton({ width = '100%', height = 16, style }: Props) {
  const reduce = useReduceMotion();
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduce) {
      opacity.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.5, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, opacity]);

  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no"
      style={[styles.block, { width, height, opacity }, style]}
    />
  );
}

const styles = StyleSheet.create({
  block: { backgroundColor: color.paper3, borderRadius: radius.part },
});
