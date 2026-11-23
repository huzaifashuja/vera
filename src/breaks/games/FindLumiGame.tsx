import { Check } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import Svg from 'react-native-svg';

import { t } from '../../i18n';
import { color, dur, ease, font, hitTarget, leading, radius, space, text } from '../../theme';
import { MascotImage } from '../../ui/MascotImage';
import { useReduceMotion } from '../../ui/useReduceMotion';
import type { FindRound, HiddenItem } from '../engine';
import type { GameProps } from '../types';
import { ItemArt } from './find/ItemArt';
import { Scene } from './find/SceneArt';
import { findScore, fitScene, hitRadius, hitTest, regionOf, toScreen } from './find/scene';
import { haptic } from './oasis/haptics';
import { TimeBar, useCountdown } from './oasis/TimeBar';

/** Lumi offers a hint after this long without a find. */
const HINT_AFTER_MS = 15000;
const FINISH_MS = 1100;
const PULSE_MS = 720;

/**
 * Find Lumi: a calm desert oasis drawn from the round, with Lumi and a few small things tucked
 * into the dunes. Tap what you spot; a find gets a soft pulse, a miss only a gentle shake, never
 * a penalty. Lumi whispers a hint after a quiet spell. With a screen reader on, each hidden thing
 * also gets its own button, found by exploring the scene by touch.
 */
export default function FindLumiGame({ round, onFinish, onProgress }: GameProps<FindRound>) {
  const s = t.breaks.find;
  const reduce = useReduceMotion();
  const reader = useScreenReader();
  const total = round.items.length;

  const [found, setFound] = useState<ReadonlySet<string>>(() => new Set());
  const foundRef = useRef(found);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [message, setMessage] = useState<string>(s.intro);
  const [pulses, setPulses] = useState<{ id: number; x: number; y: number; r: number }[]>([]);
  const [over, setOver] = useState(false);

  const finished = useRef(false);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const progressRef = useRef(onProgress);
  progressRef.current = onProgress;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  };
  const pulseId = useRef(0);

  const fit = fitScene(box.w, box.h);
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const finish = useCallback((score: number, line: string) => {
    if (finished.current) return;
    finished.current = true;
    setOver(true);
    setMessage(line);
    AccessibilityInfo.announceForAccessibility(line);
    haptic.done();
    later(() => finishRef.current({ completed: true, score }), FINISH_MS);
  }, []);

  const left = useCountdown(round.timeLimitS, !over, () => finish(findScore(foundRef.current.size, total), s.timeUp));

  // A quiet hint from Lumi when nothing has been found for a while.
  useEffect(() => {
    if (over) return;
    const id = setTimeout(() => {
      const next = round.items.find((it) => it.id === 'suki' && !found.has(it.id)) ?? round.items.find((it) => !found.has(it.id));
      if (!next) return;
      const { v, h } = regionOf(next);
      const line = s.hint(refOf(next.id), v, h);
      setMessage(line);
      AccessibilityInfo.announceForAccessibility(line);
    }, HINT_AFTER_MS);
    return () => clearTimeout(id);
  }, [found, over, round.items, s]);

  const findItem = (item: HiddenItem) => {
    if (finished.current || foundRef.current.has(item.id)) return;
    const next = new Set(foundRef.current);
    next.add(item.id);
    foundRef.current = next;
    setFound(next);
    haptic.place();
    progressRef.current?.(findScore(next.size, total));
    const line = item.id === 'suki' ? s.foundLumi : s.found(refOf(item.id));
    setMessage(line);
    AccessibilityInfo.announceForAccessibility(s.foundAnnounce(nameOf(item.id), next.size, total));
    if (!reduce) {
      const p = toScreen(fit, item);
      const id = ++pulseId.current;
      setPulses((ps) => [...ps, { id, x: p.x, y: p.y, r: hitRadius(fit, item) }]);
      later(() => setPulses((ps) => ps.filter((x) => x.id !== id)), PULSE_MS + 60);
    }
    if (next.size >= total) later(() => finish(1, s.done), reduce ? 0 : PULSE_MS);
  };

  const onTap = (e: GestureResponderEvent) => {
    if (over) return;
    const item = hitTest(round.items, foundRef.current, fit, { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY });
    if (item) {
      findItem(item);
      return;
    }
    haptic.soft();
    setMessage(s.miss);
    if (!reduce) {
      const step = { duration: dur.micro / 2, easing: Easing.bezier(...ease.inOut) };
      shake.value = withSequence(withTiming(5, step), withTiming(-4, step), withTiming(2, step), withTiming(0, step));
    }
  };

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - box.w) > 0.5 || Math.abs(height - box.h) > 0.5) setBox({ w: width, h: height });
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={s.progressLabel}
          accessibilityValue={{ min: 0, max: total, now: found.size, text: s.progress(found.size, total) }}
        >
          <Text style={styles.progress}>{s.progress(found.size, total)}</Text>
        </View>
        <View style={styles.timer}>
          <TimeBar limitS={round.timeLimitS} leftS={left} running={!over} reduceMotion={reduce} />
        </View>
      </View>

      <Animated.View style={[styles.stage, shakeStyle]} onLayout={onLayout}>
        {fit.s > 0 ? (
          <>
            <View pointerEvents="none" style={[styles.scene, { left: fit.x, top: fit.y, width: fit.width, height: fit.height }]}>
              <Scene round={round} found={found} width={fit.width} height={fit.height} />
            </View>
            <Pressable
              onPress={onTap}
              disabled={over}
              accessibilityRole="imagebutton"
              accessibilityLabel={s.sceneLabel}
              importantForAccessibility={reader ? 'no' : 'auto'}
              accessibilityElementsHidden={reader}
              style={StyleSheet.absoluteFill}
            />
            {reader
              ? round.items
                  .filter((it) => !found.has(it.id))
                  .map((it) => {
                    const p = toScreen(fit, it);
                    return (
                      <Pressable
                        key={it.id}
                        onPress={() => findItem(it)}
                        disabled={over}
                        accessibilityRole="button"
                        accessibilityLabel={s.itemButton(nameOf(it.id))}
                        accessibilityHint={s.itemButtonHint}
                        style={[styles.readerSpot, { left: p.x - hitTarget / 2, top: p.y - hitTarget / 2 }]}
                      />
                    );
                  })
              : null}
            {pulses.map((p) => (
              <Pulse key={p.id} x={p.x} y={p.y} r={p.r} />
            ))}
          </>
        ) : null}
      </Animated.View>

      <View style={styles.suki} accessibilityLiveRegion="polite">
        <MascotImage size={space.xl} pose="playful" variant="face" />
        <Text style={styles.message}>{message}</Text>
      </View>

      <View style={styles.chips} accessibilityLabel={s.listLabel}>
        {round.items.map((it) => {
          const done = found.has(it.id);
          const name = nameOf(it.id);
          return (
            <View
              key={it.id}
              accessible
              accessibilityLabel={done ? s.chipFound(name) : s.chipLeft(name)}
              style={[styles.chip, done && styles.chipDone]}
            >
              <Svg width={CHIP_ICON} height={CHIP_ICON} viewBox="-8 -8 16 16">
                <ItemArt id={it.id} />
              </Svg>
              <Text style={styles.chipText}>{name}</Text>
              {done ? <Check size={16} color={color.primaryInk} strokeWidth={2.5} /> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const nameOf = (id: string) => t.breaks.find.items[id] ?? t.breaks.find.itemFallback;
const refOf = (id: string) => t.breaks.find.itemRefs[id] ?? t.breaks.find.itemRefFallback;

/** A soft forest ring that widens and fades where something was found. */
function Pulse({ x, y, r }: { x: number; y: number; r: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: PULSE_MS, easing: Easing.bezier(...ease.out) });
  }, [p]);
  const style = useAnimatedStyle(() => ({ opacity: 0.8 * (1 - p.value), transform: [{ scale: 0.5 + p.value * 1.1 }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.pulse, { left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: r }, style]}
    />
  );
}

/** True while a screen reader is on. */
function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((v) => {
        if (alive) setOn(v);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return on;
}

const CHIP_ICON = 20;

const styles = StyleSheet.create({
  root: { flex: 1, gap: space.md, paddingHorizontal: space.md, paddingTop: space.sm },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  progress: { fontFamily: font.display, fontSize: text.md, lineHeight: leading.md, color: color.ink, fontVariant: ['tabular-nums'] },
  timer: { flex: 1 },
  stage: { flex: 1, minHeight: space['3xl'] * 2 },
  scene: { position: 'absolute', borderRadius: radius.panel, overflow: 'hidden', backgroundColor: color.paper2 },
  readerSpot: { position: 'absolute', width: hitTarget, height: hitTarget },
  pulse: { position: 'absolute', borderWidth: 2, borderColor: color.primaryInk, backgroundColor: color.primarySoft },
  suki: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: space.xl },
  message: { flex: 1, fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.ink2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2xs'],
    minHeight: space.xl - space.xs,
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.sandEdge,
    backgroundColor: color.surface,
  },
  chipDone: { backgroundColor: color.primarySoft, borderColor: color.primaryInk },
  chipText: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.ink },
});
