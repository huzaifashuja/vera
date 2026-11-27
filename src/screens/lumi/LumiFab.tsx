import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet } from 'react-native';

import { t } from '../../i18n';
import { color, dur, ease, radius, shadow, space } from '../../theme';
import { useReduceMotion } from '../../ui';
import { MascotImage } from '../../ui/MascotImage';
import { onScrollDirection } from '../../ui/scrollSignal';
import { openLumi } from './openLumi';

/** The tabs that show the button. Today has Lumi's own card with an ask field (the button covered its Send), Settings has its own Lumi rows, and the chat is Lumi itself. */
export const FAB_TABS: readonly string[] = ['Insights', 'Feed', 'BreaksTab'];
export const FAB_SIZE = 56;

type Props = {
  /** The focused tab's route name. */
  tab: string;
  /** Distance from the bottom of the tab navigator: the tab bar's height plus a gap. */
  bottom: number;
  /** Hidden while the first-time guide is up. */
  hidden?: boolean;
};

/**
 * Lumi's round face floating at the bottom right of the main tabs, just above the tab bar. One
 * tap opens the chat. It slides away while the page scrolls down and comes back on the way up
 * (or simply hides and shows with reduce motion on). The pages leave room under their last item
 * (Screen's `fab`), so it never covers a button at the end of a page.
 */
export function LumiFab({ tab, bottom, hidden }: Props) {
  const reduce = useReduceMotion();
  const [away, setAway] = useState(false);
  const v = useRef(new Animated.Value(1)).current;
  const onTab = FAB_TABS.includes(tab);
  const show = onTab && !hidden && !away;

  // A new tab starts with the button showing.
  useEffect(() => setAway(false), [tab]);
  useEffect(() => onScrollDirection((dir) => setAway(dir === 'down')), []);

  useEffect(() => {
    const to = show ? 1 : 0;
    if (reduce) v.setValue(to);
    else Animated.timing(v, { toValue: to, duration: dur.short, easing: show ? Easing.bezier(...ease.out) : Easing.bezier(...ease.in), useNativeDriver: true }).start();
  }, [show, reduce, v]);

  if (!onTab || hidden) return null;
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [FAB_SIZE + space.lg, 0] });
  return (
    <Animated.View
      pointerEvents={show ? 'box-none' : 'none'}
      importantForAccessibility={show ? 'auto' : 'no-hide-descendants'}
      style={[styles.wrap, { bottom, opacity: v, transform: [{ translateY }] }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.lumi.touch.fab}
        accessibilityHint={t.lumi.touch.fabHint}
        onPress={() => openLumi({ entry: 'chat' })}
        android_ripple={{ color: color.primaryGlow, borderless: true, radius: FAB_SIZE / 2 }}
        style={({ pressed }) => [styles.fab, pressed && styles.pressed]}
      >
        <MascotImage size={FAB_SIZE - 6} pose="happy" variant="face" style={styles.face} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', end: space.md },
  fab: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    borderWidth: 2,
    borderColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  face: { borderRadius: (FAB_SIZE - 6) / 2, backgroundColor: color.primarySoft },
  pressed: { transform: [{ scale: 0.96 }] },
});
