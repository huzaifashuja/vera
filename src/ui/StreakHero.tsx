import { Check, Flame, Snowflake, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { t } from '../i18n';
import type { StreakState, StripDay } from '../streak/streakEngine';
import { color, font, leading, radius, shadow, space, text } from '../theme';
import { Aurora } from './Atmosphere';
import { ProgressRing } from './ProgressRing';
import { Chip } from './Widgets';

function weekday(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'narrow',
  });
}

function DayDot({ day }: { day: StripDay }) {
  const s = day.status;
  const isToday = s === 'today';
  const filled = s === 'done' || (isToday && day.done);
  return (
    <View style={styles.dayCell}>
      <Text style={[styles.dayLetter, isToday && styles.dayLetterToday]}>{weekday(day.day)}</Text>
      <View
        style={[
          styles.dot,
          filled && styles.dotDone,
          s === 'freeze' && styles.dotFreeze,
          s === 'repaired' && styles.dotRepaired,
          isToday && !day.done && styles.dotToday,
          (s === 'future' || s === 'before') && styles.dotFuture,
        ]}
      >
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
};

/** The streak card: Deep Oud with a brass glow, the count, today's ring and the last 7 days. */
export function StreakHero({ state, strip, done, total }: Props) {
  const todayIdx = Math.max(
    0,
    strip.findIndex((d) => d.status === 'today'),
  );
  const week = strip.slice(Math.max(0, todayIdx - 6), todayIdx + 1);
  const progress = total > 0 ? done / total : 0;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const summary = week
    .map((d) => `${d.day} ${t.today.stripStatus[d.status === 'today' && d.done ? 'todayDone' : d.status]}`)
    .join(', ');

  return (
    <View
      style={[styles.card, shadow.lift]}
      onLayout={(e) =>
        setBox({
          w: e.nativeEvent.layout.width,
          h: e.nativeEvent.layout.height,
        })
      }
    >
      {box.w > 0 ? <Aurora id="streak" width={box.w} height={box.h} /> : null}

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
        <ProgressRing
          progress={progress}
          size={84}
          stroke={8}
          track={color.nightLine}
          accessibilityLabel={t.today.progressA11y(done, total)}
        >
          <Text style={styles.ringText}>{t.today.progress(done, total)}</Text>
        </ProgressRing>
      </View>

      <View style={styles.week} accessible accessibilityLabel={`${t.today.stripA11y}. ${summary}`}>
        {week.map((d) => (
          <DayDot key={d.day} day={d} />
        ))}
      </View>

      <View style={styles.chips}>
        <Chip icon={Trophy} label={t.today.longestChip(state.longest)} fg={color.onNight} bg={color.nightLine} />
        {state.freezes > 0 ? (
          <Chip icon={Snowflake} label={t.today.freezeChip(state.freezes)} fg={color.onNight} bg={color.nightLine} />
        ) : null}
      </View>
    </View>
  );
}

const DOT = 34;

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.night,
    borderRadius: radius.card + 4,
    padding: space.lg,
    gap: space.md,
    overflow: 'hidden',
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  count: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  flame: {
    width: 48,
    height: 48,
    borderRadius: 16,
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
    marginTop: -4,
  },
  ringText: {
    fontFamily: font.displayMedium,
    fontSize: text.body,
    color: color.onNight,
    fontVariant: ['tabular-nums'],
  },
  status: {
    fontFamily: font.body,
    fontSize: text.sm,
    lineHeight: leading.sm,
    color: color.onNightMuted,
    marginTop: -space.xs,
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
  dotFuture: {
    backgroundColor: color.night,
    borderWidth: 1,
    borderColor: color.nightLine,
  },
  chips: { flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' },
});
