import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, cancelAnimation, useSharedValue, withTiming } from 'react-native-reanimated';

import { t } from '../../i18n';
import { color, dur, font, hitTarget, leading, radius, space, text, tracking } from '../../theme';
import { Button } from '../../ui/Button';
import { useReduceMotion } from '../../ui/useReduceMotion';
import type { StretchRound } from '../engine';
import type { GameProps } from '../types';
import { CountdownRing } from '../ui/CountdownRing';
import { soft, tap } from '../ui/haptics';
import { SIDED_STRETCHES, STRETCH_READY_MS, STRETCH_REST_MS, holdLeftS, stretchScore } from '../ui/present';
import { StretchFigure } from '../ui/StretchFigure';

type Stage = 'ready' | 'hold' | 'rest';
type ItemStrings = { name: string; lines: readonly string[] };

const TICK_MS = 200;

/**
 * Stretch break: three stretches, one at a time. Each has a few seconds to get into position,
 * then a hold with a circular countdown (longer at higher levels), a "switch sides" cue halfway
 * for one-sided stretches, and a short rest before the next. Skip moves on without counting it.
 * Score is the share held to the end.
 */
export default function StretchGame({ round, onFinish, onProgress }: GameProps<StretchRound>) {
  const s = t.breaks.stretch;
  const reduce = useReduceMotion();
  const total = round.stretches.length;

  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState<Stage>('ready');
  const [left, setLeft] = useState(round.stretches[0]?.holdS ?? 0);
  const [switched, setSwitched] = useState(false);

  const progress = useSharedValue(0);
  const doneCount = useRef(0);
  const finished = useRef(false);
  const finish = useRef(onFinish);
  finish.current = onFinish;
  const reduceRef = useRef(reduce);
  reduceRef.current = reduce;

  const current = round.stretches[index];
  const items = s.items as Record<string, ItemStrings | undefined>;
  const info = current ? items[current.id] : undefined;

  const advance = useCallback(() => {
    cancelAnimation(progress);
    if (index + 1 < total) {
      setIndex(index + 1);
      setStage('ready');
      setSwitched(false);
      setLeft(round.stretches[index + 1].holdS);
      progress.value = 0;
      return;
    }
    if (finished.current) return;
    finished.current = true;
    finish.current({ completed: true, score: stretchScore(doneCount.current, total) });
  }, [index, total, round, progress]);

  // Empty round (should not happen): finish straight away.
  useEffect(() => {
    if (total === 0 && !finished.current) {
      finished.current = true;
      finish.current({ completed: true, score: null });
    }
  }, [total]);

  useEffect(() => {
    if (!current) return;
    if (stage === 'ready') {
      progress.value = 0;
      const id = setTimeout(() => setStage('hold'), STRETCH_READY_MS);
      return () => clearTimeout(id);
    }
    if (stage === 'rest') {
      const id = setTimeout(advance, STRETCH_REST_MS);
      return () => clearTimeout(id);
    }
    // Hold.
    tap();
    const holdMs = current.holdS * 1000;
    const t0 = Date.now();
    const sided = SIDED_STRETCHES.has(current.id);
    let cued = false;
    if (!reduceRef.current) progress.value = withTiming(1, { duration: holdMs, easing: Easing.linear });
    const timer = setInterval(() => {
      const el = Date.now() - t0;
      setLeft(holdLeftS(current.holdS, el));
      if (reduceRef.current) progress.value = Math.min(1, el / holdMs);
      if (sided && !cued && el >= holdMs / 2) {
        cued = true;
        setSwitched(true);
        soft();
      }
      if (el >= holdMs) {
        clearInterval(timer);
        progress.value = 1;
        doneCount.current += 1;
        onProgress?.(doneCount.current / round.stretches.length);
        soft();
        setStage('rest');
      }
    }, TICK_MS);
    return () => {
      clearInterval(timer);
      cancelAnimation(progress);
    };
  }, [stage, current, advance, progress]);

  if (!current) return <View style={styles.root} />;

  const last = index + 1 >= total;
  const status = stage === 'ready' ? s.ready : stage === 'rest' ? s.done : switched ? s.switchSides : s.holding;

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.steps} accessible accessibilityLabel={s.of(index + 1, total)}>
          <Text style={styles.of}>{s.of(index + 1, total)}</Text>
          <View style={styles.dots}>
            {round.stretches.map((st, i) => (
              <View key={st.id} style={[styles.dot, i < index && styles.dotPast, i === index && styles.dotNow]} />
            ))}
          </View>
        </View>

        <Animated.View key={current.id} entering={reduce ? undefined : FadeIn.duration(dur.long)} style={styles.item}>
          <StretchFigure id={current.id} size={152} />
          <Text style={styles.name} accessibilityRole="header">
            {info?.name ?? current.id}
          </Text>
          {info?.lines.map((line) => (
            <Text key={line} style={styles.line}>
              {line}
            </Text>
          ))}
        </Animated.View>

        <View style={styles.timer}>
          <CountdownRing progress={progress} size={124} accessibilityLabel={s.left(left)}>
            <Text style={styles.seconds}>{left}</Text>
          </CountdownRing>
          <Text style={styles.status} accessibilityLiveRegion="polite">
            {status}
          </Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {stage === 'rest' ? (
          <Button
            label={last ? s.finish : s.next}
            accessibilityLabel={last ? s.finishA11y : s.nextA11y}
            onPress={() => {
              tap();
              advance();
            }}
            style={styles.cta}
          />
        ) : (
          <Button
            variant="secondary"
            label={s.skip}
            accessibilityLabel={s.skipA11y}
            onPress={() => {
              tap();
              advance();
            }}
            style={styles.cta}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'space-evenly', gap: space.md, paddingHorizontal: space.md, paddingVertical: space.sm },
  steps: { alignItems: 'center', gap: space.xs },
  of: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.muted },
  dots: { flexDirection: 'row', gap: space.xs },
  dot: { width: space.lg, height: space['2xs'] + 2, borderRadius: radius.pill, backgroundColor: color.paper3 },
  dotPast: { backgroundColor: color.primaryInk },
  dotNow: { backgroundColor: color.primary },
  item: { alignItems: 'center', gap: space.xs, maxWidth: 340 },
  name: {
    fontFamily: font.display,
    fontSize: text.xl,
    lineHeight: leading.xl,
    letterSpacing: tracking.head,
    color: color.ink,
    textAlign: 'center',
    marginTop: space.xs,
  },
  line: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.ink2, textAlign: 'center' },
  timer: { alignItems: 'center', gap: space.xs },
  seconds: { fontFamily: font.hero, fontSize: text.hero, lineHeight: leading.hero, color: color.ink, fontVariant: ['tabular-nums'] },
  status: { fontFamily: font.bodyMedium, fontSize: text.body, lineHeight: leading.body, color: color.primaryInk, minHeight: leading.body },
  footer: { paddingHorizontal: space.md, paddingTop: space.sm },
  cta: { minHeight: hitTarget + space.xs },
});
