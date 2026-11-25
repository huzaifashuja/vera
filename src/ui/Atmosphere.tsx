import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { color, ease } from '../theme';
import { useReduceMotion } from './useReduceMotion';

/**
 * Soft light for hero surfaces: a forest glow in one corner, a coral glow in the other and three
 * fine hill contours along the bottom, like a valley at dawn. `night` is for Deep Charcoal cards, `paper` for light heroes. Sizes are measured (SVG
 * percentages render wrong here).
 */
export function Aurora({
  width,
  height,
  surface = 'night',
  id = 'aurora',
}: {
  width: number;
  height: number;
  surface?: 'night' | 'paper';
  /** Unique per screen, so gradients from two heroes never collide. */
  id?: string;
}) {
  const night = surface === 'night';
  const line = night ? color.primaryGlow : color.primary;
  const hill = (lift: number) => {
    const y = height - lift;
    return `M0 ${y} C ${width * 0.28} ${y - 26}, ${width * 0.52} ${y + 18}, ${width * 0.74} ${y - 6} S ${width * 0.95} ${y - 22}, ${width} ${y - 14}`;
  };
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
      <Defs>
        <RadialGradient id={`${id}B`} cx={width * 0.95} cy={height * 0.02} rx={width * 0.85} ry={height * 0.95} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={night ? color.nightGlow : color.primary} stopOpacity={night ? 0.55 : 0.35} />
          <Stop offset="1" stopColor={night ? color.nightGlow : color.primary} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id={`${id}R`} cx={width * 0.02} cy={height * 0.98} rx={width * 0.8} ry={height * 0.8} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={color.accent} stopOpacity={night ? 0.38 : 0.4} />
          <Stop offset="1" stopColor={color.accent} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={width} height={height} fill={`url(#${id}B)`} />
      <Rect width={width} height={height} fill={`url(#${id}R)`} />
      <G fill="none" stroke={line} strokeWidth={1} strokeLinecap="round">
        <Path d={hill(18)} opacity={night ? 0.22 : 0.3} />
        <Path d={hill(34)} opacity={night ? 0.14 : 0.2} />
        <Path d={hill(50)} opacity={night ? 0.08 : 0.12} />
      </G>
    </Svg>
  );
}

/** A soft mint wash at the top of a screen with one peach hill line, fading into the linen. */
export function HillBackdrop({ height = 340 }: { height?: number }) {
  const { width } = useWindowDimensions();
  return (
    <Svg style={[styles.backdrop, { height, width }]} width={width} height={height} pointerEvents="none">
      <Defs>
        <LinearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color.primarySoft} stopOpacity={1} />
          <Stop offset="1" stopColor={color.paper} stopOpacity={0} />
        </LinearGradient>
        <LinearGradient id="ridge" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={color.accentSoft} stopOpacity={0.9} />
          <Stop offset="1" stopColor={color.primarySoft} stopOpacity={0.2} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill="url(#wash)" />
      <Path
        d={`M0 ${height * 0.42} C ${width * 0.3} ${height * 0.3}, ${width * 0.55} ${height * 0.52}, ${width} ${height * 0.36} L ${width} ${height * 0.5} C ${width * 0.62} ${height * 0.62}, ${width * 0.33} ${height * 0.46}, 0 ${height * 0.58} Z`}
        fill="url(#ridge)"
        opacity={0.55}
      />
    </Svg>
  );
}

/**
 * Fades and lifts its child in once, after `index * 70` ms. Use on the first render of a
 * screen for a staggered reveal. Skipped when reduce motion is on.
 */
export function Reveal({
  index = 0,
  children,
  style,
}: {
  index?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      v.setValue(1);
      return;
    }
    Animated.timing(v, {
      toValue: 1,
      duration: 460,
      delay: index * 70,
      easing: Easing.bezier(...ease.out),
      useNativeDriver: true,
    }).start();
  }, [index, reduce, v]);
  const translateY = v.interpolate({
    inputRange: [0, 1],
    outputRange: [14, 0],
  });
  return <Animated.View style={[{ opacity: v, transform: [{ translateY }] }, style]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0 },
});
