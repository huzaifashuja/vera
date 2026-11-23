import { Check, Snowflake } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import type { StripDay } from '../streak/streakEngine';
import { color, space } from '../theme';

/** Actions planned and done on one day. */
export type DayProgress = { done: number; planned: number };

export const DOT = 34;

/**
 * One segment per planned action, forest for each one done, so a day with 1 or 2 of 3 done reads
 * as part done. Sizes are measured numbers (percent sizes render wrong in react-native-svg here).
 */
function Segments({ done, planned }: DayProgress) {
  const stroke = 3;
  const r = (DOT - stroke) / 2;
  const c = 2 * Math.PI * r;
  const step = c / planned;
  const gap = planned > 1 ? 3 : 0;
  return (
    <Svg width={DOT} height={DOT} style={StyleSheet.absoluteFill}>
      {Array.from({ length: planned }, (_, i) => (
        <Circle
          key={i}
          cx={DOT / 2}
          cy={DOT / 2}
          r={r}
          fill="none"
          stroke={i < done ? color.primaryGlow : color.nightLine}
          strokeWidth={stroke}
          strokeDasharray={`${step - gap} ${c}`}
          strokeDashoffset={-i * step}
          strokeLinecap="butt"
          transform={`rotate(-90 ${DOT / 2} ${DOT / 2})`}
        />
      ))}
    </Svg>
  );
}

/**
 * One day's circle on the dark streak card (and in the "How your streak works" legend):
 * all done is solid forest with a tick, some done shows one segment per task (forest when done),
 * today always shows its segments, a freeze is solid coral, a repaired day has a coral ring, and a
 * day with nothing done is an empty circle. Forest only ever means done.
 */
export function StreakDot({ day, progress }: { day: StripDay; progress?: DayProgress }) {
  const s = day.status;
  const isToday = s === 'today';
  // A full tick only when every planned action is done; a day with some done shows segments.
  const all = progress && progress.planned > 0 ? progress.done >= progress.planned : true;
  const filled = (s === 'done' || (isToday && day.done)) && all;
  // Today always shows its segments (all faint until a task is done); an earlier day only when part done.
  const partial =
    !filled &&
    progress != null &&
    progress.planned > 0 &&
    (isToday || (progress.planned > 1 && progress.done > 0 && progress.done < progress.planned));
  return (
    <View
      style={[
        styles.dot,
        filled && styles.dotDone,
        s === 'freeze' && styles.dotFreeze,
        s === 'repaired' && styles.dotRepaired,
        (s === 'future' || s === 'before') && styles.dotFuture,
        partial && styles.dotPartial,
      ]}
    >
      {partial ? <Segments done={progress!.done} planned={progress!.planned} /> : null}
      {filled ? <Check size={14} color={color.night} strokeWidth={3} /> : null}
      {s === 'freeze' ? <Snowflake size={13} color={color.night} strokeWidth={2.5} /> : null}
    </View>
  );
}

/** Today is marked by a small sage dot below its circle, never by a sage ring (sage means done). */
export function TodayMark({ on }: { on: boolean }) {
  return <View style={[styles.todayMark, on && styles.todayMarkOn]} />;
}

const styles = StyleSheet.create({
  // Every day with nothing done is an empty circle: only done (light sage) and freeze (coral) are filled,
  // and a part-done day shows its segments.
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: 'transparent',
    borderWidth: 2,
    borderColor: color.nightLine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: { backgroundColor: color.primaryGlow, borderWidth: 0 },
  dotFreeze: { backgroundColor: color.accent, borderWidth: 0 },
  dotRepaired: {
    backgroundColor: 'transparent',
    borderWidth: 2,
    borderColor: color.accent,
  },
  // Segments draw the edge; no border underneath.
  dotPartial: { backgroundColor: 'transparent', borderWidth: 0 },
  todayMark: { width: 5, height: 5, borderRadius: 2.5, marginTop: space['2xs'] },
  todayMarkOn: { backgroundColor: color.primaryGlow },
  dotFuture: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: color.nightLine,
  },
});
