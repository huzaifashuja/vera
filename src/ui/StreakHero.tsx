import { ChevronRight, Flame, Snowflake, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '../i18n';
import { dayKey } from '../streak/dayKey';
import { MAX_FREEZES, type StreakState, type StripDay } from '../streak/streakEngine';
import { color, font, hitTarget, leading, radius, space, text } from '../theme';
import { NightCard } from './NightCard';
import { ProgressRing } from './ProgressRing';
import { StreakDot, TodayMark, type DayProgress } from './StreakDot';
import { StreakInfoSheet } from './StreakInfoSheet';
import { Chip } from './Widgets';

function weekday(key: string, style: 'narrow' | 'long'): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: style,
  });
}

export type { DayProgress } from './StreakDot';

function DayDot({ day, progress }: { day: StripDay; progress?: DayProgress }) {
  const isToday = day.status === 'today';
  return (
    <View style={styles.dayCell}>
      <Text style={[styles.dayLetter, isToday && styles.dayLetterToday]}>{weekday(day.day, 'narrow')}</Text>
      <StreakDot day={day} progress={progress} />
      <TodayMark on={isToday} />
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

/**
 * The streak card: Deep Charcoal with a forest glow, the count, today's ring, the last 7 days, the
 * freezes held and an info button that explains the streak (StreakInfoSheet).
 */
export function StreakHero({ state, strip, done, total, progress: days = {} }: Props) {
  const [info, setInfo] = useState(false);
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
      {/* Freezes on the left, always shown so the user knows what protects a missed day; on the right,
          Learn more opens how the streak works. Both open the same sheet. */}
      <View style={styles.head}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.today.freezeChipA11y(state.freezes, MAX_FREEZES)}
          onPress={() => setInfo(true)}
          style={styles.headButton}
        >
          <Chip
            icon={Snowflake}
            label={t.today.freezeChip(state.freezes, MAX_FREEZES)}
            fg={color.onNight}
            bg={state.freezes > 0 ? color.night2 : color.nightLine}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.today.streakInfo.learnMoreA11y}
          accessibilityHint={t.today.streakInfo.openHint}
          onPress={() => setInfo(true)}
          style={({ pressed }) => [styles.headButton, styles.learn, pressed && styles.learnPressed]}
        >
          <Text style={styles.learnText}>{t.today.streakInfo.learnMore}</Text>
          <ChevronRight size={16} color={color.primaryGlow} strokeWidth={2.4} />
        </Pressable>
      </View>

      <View style={styles.top}>
        <View
          style={styles.count}
          accessible
          accessibilityLabel={`${t.today.current}: ${t.common.days(state.current)}. ${t.today.longest}: ${t.common.days(state.longest)}`}
        >
          <View style={styles.flame}>
            <Flame size={22} color={color.night} strokeWidth={2.2} fill={color.accent} />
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
      {showBest ? (
        <View style={styles.chips}>
          <Chip icon={Trophy} label={t.today.longestChip(state.longest)} fg={color.onNight} bg={color.nightLine} />
        </View>
      ) : null}

      <StreakInfoSheet
        visible={info}
        onClose={() => setInfo(false)}
        state={state}
        today={strip.find((d) => d.status === 'today')?.day ?? dayKey(new Date())}
      />
    </NightCard>
  );
}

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
    backgroundColor: color.primaryGlow,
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
    color: color.primaryGlow,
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
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    marginTop: -space.xs,
    marginBottom: -space.xs,
  },
  // 48dp tall tap areas around the chip and the link.
  headButton: { minHeight: hitTarget, justifyContent: 'center' },
  learn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3xs'],
    paddingStart: space.sm,
    paddingEnd: space.xs,
    borderRadius: radius.pill,
    marginEnd: -space.xs,
  },
  learnPressed: { backgroundColor: color.nightLine },
  learnText: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryGlow },
  chips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    flexWrap: 'wrap',
  },
});
