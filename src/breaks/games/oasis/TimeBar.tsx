import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { t } from '../../../i18n';
import { color, font, leading, radius, space, text } from '../../../theme';

/**
 * Time for a puzzle break: a countdown hook and a calm bar that slowly fills with sand. No red,
 * no ticking seconds; the label only says roughly how long is left. Shared by Oasis Blocks and
 * Find Suki.
 */

/** Seconds left in a round of `limitS`, from the wall clock. Calls onEnd once at zero. */
export function useCountdown(limitS: number, running: boolean, onEnd: () => void): number {
  const startedAt = useRef(Date.now());
  const ended = useRef(false);
  const endRef = useRef(onEnd);
  endRef.current = onEnd;
  const [left, setLeft] = useState(limitS);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const remaining = Math.max(0, limitS - (Date.now() - startedAt.current) / 1000);
      setLeft(Math.ceil(remaining));
      if (remaining <= 0 && !ended.current) {
        ended.current = true;
        endRef.current();
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [limitS, running]);

  return left;
}

type Props = {
  limitS: number;
  leftS: number;
  running: boolean;
  reduceMotion: boolean;
};

const BAR = 6;

export function TimeBar({ limitS, leftS, running, reduceMotion }: Props) {
  const done = useSharedValue(limitS > 0 ? 1 - leftS / limitS : 1);
  // Restart the glide only when it starts or stops, not on every label tick.
  const leftRef = useRef(leftS);
  leftRef.current = leftS;

  useEffect(() => {
    const from = limitS > 0 ? 1 - leftRef.current / limitS : 1;
    if (!running) {
      cancelAnimation(done);
      return;
    }
    if (reduceMotion) return;
    done.value = from;
    done.value = withTiming(1, { duration: Math.max(0, leftRef.current * 1000), easing: Easing.linear });
    return () => cancelAnimation(done);
  }, [running, reduceMotion, limitS, done]);

  // Without motion the bar steps with the label instead of gliding.
  useEffect(() => {
    if (reduceMotion && limitS > 0) done.value = 1 - leftS / limitS;
  }, [reduceMotion, leftS, limitS, done]);

  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0, Math.min(1, done.value)) }] }));
  const label = t.breaks.timer.left(leftS);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t.breaks.timer.label}
      accessibilityValue={{ min: 0, max: limitS, now: limitS - leftS, text: label }}
      style={styles.wrap}
    >
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, fill]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space['2xs'] },
  label: { fontFamily: font.body, fontSize: text.xs, lineHeight: leading.xs, color: color.muted, textAlign: 'right' },
  track: { height: BAR, borderRadius: radius.pill, backgroundColor: color.paper3, overflow: 'hidden' },
  fill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: color.brass,
    opacity: 0.7,
    borderRadius: radius.pill,
    transformOrigin: 'left center',
  },
});
