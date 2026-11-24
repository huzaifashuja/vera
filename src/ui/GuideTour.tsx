import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Animated,
  Easing,
  findNodeHandle,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { loadSettings } from '../db/settings';
import { t } from '../i18n';
import { useApp } from '../state/AppState';
import { color, dur, font, leading, radius, shadow, space, text, tracking } from '../theme';
import { Button } from './Button';
import { MascotImage } from './MascotImage';
import { TAB_COUNT, tabBarHeight, tabCenterX, tabRing } from './guideLayout';
import { useReduceMotion } from './useReduceMotion';

const TAIL = 10;
const MASCOT_SIZE = 56;
const DOT = 6;

/**
 * The first-time guide: Lumi points at each bottom tab once, with a title and a few short points.
 * It shows while `guideSeen` is false (first after setup, or again from Settings) and
 * sets it true on Skip or Start. Lives inside the tab navigator, over the tab bar.
 */
export function GuideTour() {
  const { settings, update, reloadSettings } = useApp();
  const visible = !settings.guideSeen;
  const [step, setStep] = useState(0);
  const [closing, setClosing] = useState(false);
  /** Skipped or finished while this guide was mounted. */
  const finished = useRef(false);

  useEffect(() => {
    if (!visible) return;
    if (!finished.current) {
      setStep(0);
      setClosing(false);
      return;
    }
    // Shown as "not seen" again after it was skipped or finished here. Only a real replay from
    // Settings, which saves "not seen", starts it again at the first tab. Anything else (an out
    // of date copy of the settings) leaves it closed and the copy is read again from storage.
    let live = true;
    void loadSettings()
      .then((saved) => {
        if (!live) return;
        if (saved.guideSeen) {
          void reloadSettings();
          return;
        }
        finished.current = false;
        setStep(0);
        setClosing(false);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [visible, reloadSettings]);

  // Skip and Start (the last step) both end here.
  const finish = useCallback(() => {
    finished.current = true;
    setClosing(true);
    void update('guideSeen', true);
  }, [update]);

  if (!visible || closing) return null;
  return <Tour step={step} onNext={() => (step >= TAB_COUNT - 1 ? finish() : setStep(step + 1))} onSkip={finish} />;
}

function Tour({ step, onNext, onSkip }: { step: number; onNext: () => void; onSkip: () => void }) {
  const g = t.guide;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduce = useReduceMotion();

  const ring = tabRing(step, width, insets.bottom, space.xs);
  const centre = tabCenterX(step, width);
  const last = step === TAB_COUNT - 1;
  const { title, points } = g.steps[step];
  const count = g.count(step + 1, TAB_COUNT);

  // Fade the overlay in once, then slide the ring and fade the bubble on each step.
  const fade = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const ringX = useRef(new Animated.Value(ring.left)).current;
  const bubble = useRef(new Animated.Value(1)).current;
  const first = useRef(true);

  useEffect(() => {
    if (reduce) {
      fade.setValue(1);
      return;
    }
    Animated.timing(fade, { toValue: 1, duration: dur.long, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [fade, reduce]);

  useEffect(() => {
    if (reduce || first.current) {
      first.current = false;
      ringX.setValue(ring.left);
      bubble.setValue(1);
      return;
    }
    bubble.setValue(0);
    Animated.parallel([
      Animated.timing(ringX, { toValue: ring.left, duration: dur.short, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(bubble, { toValue: 1, duration: dur.short, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [ring.left, reduce, ringX, bubble]);

  // Screen readers: move focus to the bubble on every step, so its text is read out.
  const bubbleRef = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    const id = setTimeout(() => {
      const node = bubbleRef.current ? findNodeHandle(bubbleRef.current) : null;
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    }, 150);
    return () => clearTimeout(id);
  }, [step]);

  // Android back closes the guide instead of leaving the screen behind it.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onSkip();
      return true;
    });
    return () => sub.remove();
  }, [onSkip]);

  const gutter = space.md;
  const tailLeft = Math.min(Math.max(centre - gutter - TAIL, space.md), width - 2 * gutter - space.md - 2 * TAIL);
  const bubbleBottom = tabBarHeight(insets.bottom) + space.sm;
  // Never taller than the space above the tab bar; the points scroll when they do not fit.
  const maxHeight = Math.max(height - insets.top - space.md - bubbleBottom, 0);
  const slide = bubble.interpolate({ inputRange: [0, 1], outputRange: [space.xs, 0] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]} accessibilityViewIsModal>
      <View style={[StyleSheet.absoluteFill, styles.scrim]} importantForAccessibility="no" accessible={false} />

      <Animated.View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.ring,
          { width: ring.width, height: ring.height, bottom: ring.bottom, left: 0, transform: [{ translateX: ringX }] },
        ]}
      />

      <Animated.View
        style={[
          styles.bubbleWrap,
          { left: gutter, right: gutter, bottom: bubbleBottom },
          { opacity: bubble, transform: [{ translateY: slide }] },
        ]}
      >
        <View style={[styles.bubble, { maxHeight }]}>
          <View
            key={step}
            ref={bubbleRef}
            accessible
            accessibilityRole="text"
            accessibilityLabel={`${t.mascot.name}: ${title}. ${points.join(' ')} ${count}`}
            style={styles.row}
          >
            <MascotImage size={MASCOT_SIZE} pose="wink" variant="face" style={styles.mascot} />
            <View style={styles.copy}>
              <Text style={styles.name}>{t.mascot.name}</Text>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.count}>{count}</Text>
            </View>
          </View>
          {/* Read out with the header above, so screen readers skip the list itself. */}
          <ScrollView
            key={step}
            style={styles.scroll}
            contentContainerStyle={styles.points}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
          >
            {points.map((p) => (
              <View key={p} style={styles.point}>
                <View style={styles.dot} />
                <Text style={styles.pointText}>{p}</Text>
              </View>
            ))}
          </ScrollView>
          <View style={styles.actions}>
            <Button label={g.skip} variant="secondary" onPress={onSkip} accessibilityLabel={g.skip} style={styles.action} />
            <Button label={last ? g.start : g.next} onPress={onNext} style={styles.action} />
          </View>
        </View>
        <View style={[styles.tail, { left: tailLeft }]} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: color.scrim },
  ring: {
    position: 'absolute',
    borderRadius: radius.tile,
    borderWidth: 3,
    borderColor: color.primaryGlow,
  },
  bubbleWrap: { position: 'absolute' },
  bubble: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.md,
    gap: space.md,
    ...shadow.lift,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  mascot: { borderRadius: MASCOT_SIZE / 2, borderWidth: 2, borderColor: color.primary, backgroundColor: color.primarySoft },
  copy: { flex: 1, gap: space['3xs'] },
  name: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },
  title: { fontFamily: font.displayMedium, fontSize: text.md, lineHeight: leading.md, letterSpacing: tracking.head, color: color.ink },
  scroll: { flexGrow: 0, flexShrink: 1 },
  points: { gap: space.xs },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  // A small forest mark, centred on the first line of each point.
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: color.primary, marginTop: (leading.body - 2 - DOT) / 2 },
  pointText: { flex: 1, fontFamily: font.body, fontSize: text.body - 1, lineHeight: leading.body - 2, color: color.ink2 },
  count: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.muted },
  actions: { flexDirection: 'row', gap: space.sm },
  action: { flex: 1 },
  tail: {
    position: 'absolute',
    bottom: -TAIL + 1,
    width: 0,
    height: 0,
    borderLeftWidth: TAIL,
    borderRightWidth: TAIL,
    borderTopWidth: TAIL,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: color.surface,
  },
});
