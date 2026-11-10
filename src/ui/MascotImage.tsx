import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { dur, radius } from '../theme';
import { useReduceMotion } from './useReduceMotion';

type Props = {
  size?: number;
  /** Gentle vertical bob, 3.6 second cycle. Used only on the model setup screen. */
  bob?: boolean;
  style?: StyleProp<ViewStyle>;
};

const MASCOT = require('../../assets/mascot/camel.png');
const CYCLE = 3600;

/**
 * The camel mascot, the supplied image only. It has its own warm backdrop, so it is shown
 * as a rounded tile on sand until a transparent version exists.
 */
export function MascotImage({ size = 160, bob = false, style }: Props) {
  const reduce = useReduceMotion();
  const y = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!bob || reduce) {
      y.setValue(0);
      return;
    }
    const half = CYCLE / 2;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(y, { toValue: -6, duration: half, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(y, { toValue: 0, duration: half, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [bob, reduce, y]);

  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[{ width: size, height: size, borderRadius: radius.panel, overflow: 'hidden', transform: [{ translateY: y }] }, style]}
    >
      <Image source={MASCOT} style={styles.image} resizeMode="cover" fadeDuration={dur.short} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  image: { width: '100%', height: '100%' },
});
