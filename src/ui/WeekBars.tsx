import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, font, leading, radius, shadow, space, text } from '../theme';

type Props = {
  /** Day keys (YYYY-MM-DD), oldest first. */
  days: string[];
  /** One value per day, same order. */
  values: number[];
  /** How a value reads in the bubble ("45 min", "6,200"). Defaults to the plain number. */
  format?: (value: number) => string;
  /** 'night' bars sit on the dark hero card, 'light' on a white card. */
  surface?: 'night' | 'light';
  height?: number;
  accessibilityLabel: string;
};

function dayDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}
const weekday = (key: string) => dayDate(key).toLocaleDateString(undefined, { weekday: 'narrow' });
const weekdayShort = (key: string) => dayDate(key).toLocaleDateString(undefined, { weekday: 'short' });

/** How long the bubble stays after the finger lifts. */
const BUBBLE_MS = 2000;

/**
 * Seven rounded-top bars with a weekday letter under each. The last bar (today) is highlighted.
 * Long-press (or tap) a bar to see its day and number in a small bubble above it.
 * A day with 0 shows a flat grey stub, not a small forest bar, so it never reads as a value.
 * Columns touch (the gap is padding inside each one) so every point on the chart is tappable.
 */
export function WeekBars({ days, values, format = (v) => v.toLocaleString(), surface = 'light', height = 96, accessibilityLabel }: Props) {
  const max = Math.max(...values, 1);
  const night = surface === 'night';
  const [active, setActive] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const show = (i: number) => {
    if (timer.current) clearTimeout(timer.current);
    setActive(i);
  };
  const hideSoon = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setActive(null), BUBBLE_MS);
  };

  return (
    <View style={[styles.chart, { height }]} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      {days.map((d, i) => {
        const v = values[i] ?? 0;
        const today = i === days.length - 1;
        const empty = v <= 0;
        const fill = empty
          ? night
            ? color.nightLine
            : color.paper3
          : today
            ? night
              ? color.accent // today in coral on the navy hero
              : color.primary
            : night
              ? color.primaryGlow // forest does not read on navy; light sage does (8.1:1)
              : color.primaryGlow;
        const pct = empty ? 0 : Math.max(4, (v / max) * 100);
        const isActive = active === i;
        const edge = i === 0 ? styles.bubbleStart : i === days.length - 1 ? styles.bubbleEnd : styles.bubbleMid;
        return (
          <Pressable
            key={d}
            style={styles.col}
            onPress={() => {
              show(i);
              hideSoon();
            }}
            onLongPress={() => show(i)}
            onPressOut={hideSoon}
            delayLongPress={250}
            importantForAccessibility="no"
          >
            <View style={styles.wrap}>
              <View
                style={[
                  styles.bar,
                  empty ? styles.stub : { height: `${pct}%` },
                  { backgroundColor: fill },
                  !empty && !today && !isActive && styles.dim,
                  isActive && styles.barActive,
                ]}
              />
              {isActive ? (
                <View pointerEvents="none" style={[styles.bubble, edge, { bottom: `${Math.min(pct, 70)}%` }]}>
                  <Text style={styles.bubbleValue} numberOfLines={1}>
                    {format(v)}
                  </Text>
                  <Text style={styles.bubbleDay} numberOfLines={1}>
                    {weekdayShort(d)}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text
              style={[
                styles.letter,
                night ? styles.letterNight : styles.letterLight,
                (today || isActive) && (night ? styles.todayNight : styles.today),
              ]}
            >
              {weekday(d)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Bars stay 8 apart, but as padding inside each column, so the tap areas meet.
  chart: { flexDirection: 'row', marginHorizontal: -space['2xs'] },
  col: { flex: 1, alignItems: 'center', gap: space['2xs'], paddingHorizontal: space['2xs'] },
  wrap: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  bar: {
    width: '100%',
    borderTopLeftRadius: radius.part,
    borderTopRightRadius: radius.part,
    borderBottomLeftRadius: radius.part / 2,
    borderBottomRightRadius: radius.part / 2,
  },
  stub: { height: space['2xs'], borderRadius: radius.pill },
  barActive: { opacity: 1 },
  dim: { opacity: 0.8 },
  bubble: {
    position: 'absolute',
    marginBottom: space.xs,
    minWidth: space['2xl'],
    paddingHorizontal: space.sm,
    paddingVertical: space['2xs'],
    borderRadius: radius.chip,
    backgroundColor: color.surface,
    alignItems: 'center',
    zIndex: 10,
    ...shadow.lift,
  },
  bubbleMid: { alignSelf: 'center' },
  bubbleStart: { left: 0 },
  bubbleEnd: { right: 0 },
  bubbleValue: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.ink, fontVariant: ['tabular-nums'] },
  bubbleDay: { fontFamily: font.body, fontSize: text.xs, lineHeight: leading.xs, color: color.muted },
  letter: { fontFamily: font.bodyMedium, fontSize: text.xs, lineHeight: leading.xs },
  letterNight: { color: color.onNightMuted },
  letterLight: { color: color.muted },
  today: { color: color.primaryInk },
  // primaryInk is too dark to read on the Deep Charcoal hero.
  todayNight: { color: color.primaryGlow },
});
