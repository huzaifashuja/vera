import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import mark from '../../../assets/brand/sukoon-mark.json';
import { t } from '../../i18n';
import { color, dur, font, leading, space, text, tracking } from '../../theme';
import { useReduceMotion } from '../../ui/useReduceMotion';
import type { BreatheRound } from '../engine';
import type { GameProps } from '../types';
import { soft, tap } from '../ui/haptics';
import { breathAt, type BreathPhase } from '../ui/present';

/** Ring scale at rest and at the top of an inhale, and the static scale under reduce motion. */
const STILL = 0.75;
const TICK_MS = 100;

/**
 * Breathe with Suki: the bronze sphere from the logo in a soft ring that grows on the inhale and
 * shrinks on the exhale, at the round's pace (4 s in, 6 s out: six breaths a minute). The pace
 * runs on its own; holding the sphere during the inhale adds a rose glow, nothing more.
 * Under reduce motion nothing scales: the words change and a seconds count shows instead.
 */
export default function BreatheGame({ round, onFinish, onProgress }: GameProps<BreatheRound>) {
  const s = t.breaks.breathe;
  const reduce = useReduceMotion();
  const { width } = useWindowDimensions();
  const size = Math.min(width - space.lg * 2, 300);

  const [phase, setPhase] = useState<BreathPhase>('ready');
  const [breath, setBreath] = useState(0);
  const [left, setLeft] = useState(0);

  const p = useSharedValue(0);
  const held = useSharedValue(0);
  const phaseRef = useRef<BreathPhase>('ready');
  const finish = useRef(onFinish);
  finish.current = onFinish;
  const progress = useRef(onProgress);
  progress.current = onProgress;
  const reduceRef = useRef(reduce);
  reduceRef.current = reduce;

  useEffect(() => {
    const t0 = Date.now();
    let lastBreath = -1;
    let lastLeft = -1;
    let done = false;
    const step = () => {
      if (done) return;
      const st = breathAt(round, Date.now() - t0);
      const secs = Math.ceil(st.phaseLeftMs / 1000);
      if (secs !== lastLeft) {
        lastLeft = secs;
        setLeft(secs);
      }
      if (st.phase === phaseRef.current && st.breath === lastBreath) return;
      const changed = st.phase !== phaseRef.current;
      phaseRef.current = st.phase;
      lastBreath = st.breath;
      setPhase(st.phase);
      setBreath(st.breath);
      // Breaths fully done so far, for a stopped round.
      progress.current?.(Math.max(0, st.breath - 1) / round.breaths);
      if (st.phase === 'done') {
        done = true;
        clearInterval(timer);
        cancelAnimation(p);
        p.value = withTiming(0, { duration: dur.long, easing: Easing.out(Easing.quad) });
        finish.current({ completed: true, score: 1 });
        return;
      }
      if (changed && st.phase !== 'ready') soft();
      if (reduceRef.current) {
        p.value = STILL;
        return;
      }
      const target = st.phase === 'in' ? 1 : 0;
      p.value = withTiming(target, { duration: st.phaseLeftMs, easing: Easing.inOut(Easing.sin) });
    };
    const timer = setInterval(step, TICK_MS);
    step();
    return () => {
      done = true;
      clearInterval(timer);
      cancelAnimation(p);
    };
  }, [round, p]);

  useEffect(() => {
    if (reduce) {
      cancelAnimation(p);
      p.value = STILL;
    }
  }, [reduce, p]);

  const halo = useAnimatedStyle(() => ({
    opacity: 0.45 + 0.45 * p.value,
    transform: [{ scale: 0.55 + 0.45 * p.value }],
  }));
  const ring = useAnimatedStyle(() => ({
    opacity: 0.45 + 0.55 * p.value,
    transform: [{ scale: 0.6 + 0.4 * p.value }],
  }));
  const glow = useAnimatedStyle(() => ({
    opacity: held.value * (0.35 + 0.65 * p.value),
    transform: [{ scale: 0.8 + 0.2 * p.value }],
  }));
  const sphere = useAnimatedStyle(() => ({ transform: [{ scale: 0.94 + 0.08 * p.value }] }));

  const pressIn = () => {
    held.value = withTiming(1, { duration: dur.short, easing: Easing.out(Easing.quad) });
    if (phaseRef.current === 'in') tap();
  };
  const pressOut = () => {
    held.value = withTiming(0, { duration: dur.long, easing: Easing.out(Easing.quad) });
  };

  const word = phase === 'in' ? s.in : phase === 'out' ? s.out : s.ready;
  const layer = (k: number) => ({ width: size * k, height: size * k, borderRadius: (size * k) / 2, left: (size * (1 - k)) / 2, top: (size * (1 - k)) / 2 });
  const sphereSize = size * 0.4;

  return (
    <View style={styles.root}>
      <View style={styles.top}>
        <Text style={styles.count} accessibilityLabel={breath > 0 ? s.countA11y(breath, round.breaths) : undefined}>
          {breath > 0 ? s.count(breath, round.breaths) : s.pace(round.inhaleS, round.exhaleS)}
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={s.holdA11y}
        onPressIn={pressIn}
        onPressOut={pressOut}
        style={{ width: size, height: size }}
      >
        <Animated.View style={[styles.layer, layer(1), styles.halo, halo]} />
        <Animated.View style={[styles.layer, layer(0.62), styles.glow, glow]} />
        <Animated.View style={[styles.layer, layer(0.86), styles.ring, ring]} />
        <Animated.View style={[styles.layer, layer(0.4), sphere]} pointerEvents="none">
          <Svg width={sphereSize} height={sphereSize}>
            <Defs>
              <RadialGradient
                id="breatheSphere"
                cx={sphereSize * 0.36}
                cy={sphereSize * 0.32}
                r={sphereSize * 0.7}
                gradientUnits="userSpaceOnUse"
              >
                <Stop offset="0" stopColor={mark.colors.sphereLight} />
                <Stop offset="1" stopColor={mark.colors.sphereDark} />
              </RadialGradient>
            </Defs>
            <Circle cx={sphereSize / 2} cy={sphereSize / 2} r={sphereSize / 2} fill="url(#breatheSphere)" />
          </Svg>
        </Animated.View>
      </Pressable>

      <View style={styles.bottom}>
        <Text style={styles.phase} accessibilityLiveRegion="polite" accessibilityRole="text">
          {word}
        </Text>
        {reduce && phase !== 'done' ? <Text style={styles.left}>{s.left(left)}</Text> : null}
        <Text style={styles.hint}>{s.hold}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'space-evenly', paddingHorizontal: space.lg },
  top: { minHeight: leading.md, alignItems: 'center' },
  count: { fontFamily: font.bodyMedium, fontSize: text.body, lineHeight: leading.body, color: color.muted, fontVariant: ['tabular-nums'] },
  layer: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  halo: { backgroundColor: color.brassSoft },
  glow: { backgroundColor: color.roseSoft },
  ring: { borderWidth: 2, borderColor: color.brassInk },
  bottom: { alignItems: 'center', gap: space.xs, minHeight: leading.display + leading.sm * 3 },
  phase: {
    fontFamily: font.display,
    fontSize: text.display,
    lineHeight: leading.display,
    letterSpacing: tracking.title,
    color: color.ink,
    textAlign: 'center',
  },
  left: { fontFamily: font.bodyMedium, fontSize: text.body, lineHeight: leading.body, color: color.brassInk, fontVariant: ['tabular-nums'] },
  hint: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.muted, textAlign: 'center', maxWidth: 280 },
});
