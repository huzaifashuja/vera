import { Check, Flame, Snowflake, Trophy } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { t } from '../i18n';
import type { StreakState, StripDay } from '../streak/streakEngine';
import { color, font, leading, radius, space, text } from '../theme';
import { NightCard } from './NightCard';
import { ProgressRing } from './ProgressRing';
import { Chip } from './Widgets';

function weekday(key: string, style: 'narrow' | 'long'): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: style });
}

/** Actions planned and done on one day. */
export type DayProgress = { done: number; planned: number };

/**
 * One segment per planned action, brass for each one done, so a day with 1 or 2 of 3 done reads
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
          stroke={i < done ? color.brass : color.nightLine}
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

function DayDot({ day, progress }: { day: StripDay; progress?: DayProgress }) {
  const s = day.status;
  const isToday = s === 'today';
  // A full tick only when every planned action is done; a day with some done shows segments.
  const all = progress && progress.planned > 0 ? progress.done >= progress.planned : true;
  const filled = (s === 'done' || (isToday && day.done)) && all;
  const partial = !filled && progress != null && progress.planned > 1 && progress.done > 0 && progress.done < progress.planned;
  return (
    <View style={styles.dayCell}>
      <Text style={[styles.dayLetter, isToday && styles.dayLetterToday]}>{weekday(day.day, 'narrow')}</Text>
      <View
        style={[
          styles.dot,
          filled && styles.dotDone,
          s === 'freeze' && styles.dotFreeze,
          s === 'repaired' && styles.dotRepaired,
          isToday && !day.done && styles.dotToday,
          (s === 'future' || s === 'before') && styles.dotFuture,
          partial && styles.dotPartial,
        ]}
      >
        {partial ? <Segments done={progress!.done} planned={progress!.planned} /> : null}
        {filled ? <Check size={14} color={color.night} strokeWidth={3} /> : null}
        {s === 'freeze' ? <Snowflake size={13} color={color.night} strokeWidth={2.5} /> : null}
      </View>
    </View>
  );
}

type Props = {
  state: StreakState;
  strip: StripDay[];
  done: number;
  total: number;
  /** Actions planned and done per day (by date key), for the part-done segments. */
  progress?: Record<string, DayProgress>;
};

/** The streak card: Deep Oud with a brass glow, the count, today's ring and the last 7 days. */
export function StreakHero({ state, strip, done, total, progress: days = {} }: Props) {
  const todayIdx = Math.max(
    0,
    strip.findIndex((d) => d.status === 'today'),
  );
  const week = strip.slice(Math.max(0, todayIdx - 6), todayIdx + 1);
  const progress = total > 0 ? done / total : 0;
  const showBest = state.longest > state.current;
  // Read as weekday names ("Monday done"), not the stored date keys.
  const summary = week
    .map((d) => {
      const p = days[d.day];
      const part = p && p.planned > 0 && p.done > 0 && p.done < p.planned ? `, ${t.today.progress(p.done, p.planned)}` : '';
      return `${weekday(d.day, 'long')} ${t.today.stripStatus[d.status === 'today' && d.done ? 'todayDone' : d.status]}${part}`;
    })
    .join(', ');

  return (
    <NightCard>
      <View style={styles.top}>
        <View
          style={styles.count}
          accessible
          accessibilityLabel={`${t.today.current}: ${t.common.days(state.current)}. ${t.today.longest}: ${t.common.days(state.longest)}`}
        >
          <View style={styles.flame}>
            <Flame size={22} color={color.night} strokeWidth={2.2} fill={color.brassGlow} />
          </View>
          <View>
            <Text style={styles.number}>{state.current}</Text>
            <Text style={styles.unit} numberOfLines={1}>
              {t.today.streakUnit(state.current)}
            </Text>
          </View>
        </View>
        {/* No ring before there is a plan: "0 of 0" says nothing. */}
        {total > 0 ? (
          <ProgressRing
            progress={progress}
            size={RING}
            stroke={space.xs}
            track={color.nightLine}
            accessibilityLabel={t.today.progressA11y(done, total)}
          >
            <Text style={styles.ringText}>{t.today.progress(done, total)}</Text>
          </ProgressRing>
        ) : null}
      </View>

      <View style={styles.week} accessible accessibilityLabel={`${t.today.weekA11y}. ${summary}`}>
        {week.map((d) => (
          <DayDot key={d.day} day={d} progress={days[d.day]} />
        ))}
      </View>

      {/* The best run only adds news when it beats the current one. */}
      {showBest || state.freezes > 0 ? (
        <View style={styles.chips}>
          {showBest ? (
            <Chip icon={Trophy} label={t.today.longestChip(state.longest)} fg={color.onNight} bg={color.nightLine} />
          ) : null}
          {state.freezes > 0 ? (
            <Chip icon={Snowflake} label={t.today.freezeChip(state.freezes)} fg={color.onNight} bg={color.nightLine} />
          ) : null}
        </View>
      ) : null}
    </NightCard>
  );
}

const DOT = 34;
const RING = 84;
const FLAME = 48;

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  count: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  flame: {
    width: FLAME,
    height: FLAME,
    borderRadius: radius.tile,
    backgroundColor: color.brass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: {
    fontFamily: font.hero,
    fontSize: 72,
    lineHeight: 76,
    letterSpacing: -2,
    color: color.onNight,
    fontVariant: ['tabular-nums'],
  },
  unit: {
    fontFamily: font.bodyMedium,
    fontSize: text.sm,
    lineHeight: leading.sm,
    color: color.brassGlow,
    marginTop: -space['2xs'],
  },
  ringText: {
    fontFamily: font.displayMedium,
    fontSize: text.body,
    lineHeight: leading.body,
    color: color.onNight,
    fontVariant: ['tabular-nums'],
  },
  week: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.nightLine,
  },
  dayCell: { alignItems: 'center', gap: space.xs },
  dayLetter: {
    fontFamily: font.bodyMedium,
    fontSize: text.xs,
    lineHeight: leading.xs,
    color: color.onNightMuted,
  },
  dayLetterToday: { color: color.onNight },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: color.night2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: { backgroundColor: color.brass },
  dotFreeze: { backgroundColor: color.rose },
  dotRepaired: {
    backgroundColor: color.night2,
    borderWidth: 2,
    borderColor: color.rose,
  },
  dotToday: {
    backgroundColor: color.night2,
    borderWidth: 2,
    borderColor: color.brass,
  },
  // Segments draw the edge; no border underneath.
  dotPartial: { backgroundColor: color.night2, borderWidth: 0 },
  dotFuture: {
    backgroundColor: color.night,
    borderWidth: 1,
    borderColor: color.nightLine,
  },
  chips: { flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' },
});
