import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Clapperboard,
  FastForward,
  Sparkles,
  CloudRain,
  Flame,
  HeartHandshake,
  Hourglass,
  Moon,
  Newspaper,
  Repeat,
  Scale,
  Sofa,
  Sunset,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

import AccessibilityReader, { type NudgeLogEntry, type NudgeType } from '../../modules/accessibility-reader';
import { config } from '../config';
import { t } from '../i18n';
import { effectiveBrainrotLimit, rotMinutes } from '../plan/brainrot';
import { useApp } from '../state/AppState';
import { dayKey } from '../streak/dayKey';
import { color, font, hitTarget, leading, space, text } from '../theme';
import { Body, Label, Screen } from '../ui';
import { Reveal } from '../ui/Atmosphere';
import { Card } from '../ui/Card';
import { NightCard } from '../ui/NightCard';
import { AskLumiRow } from './lumi/AskLumiRow';
import { feedPrompt } from './lumi/touchpoints';
import { ProgressRing } from '../ui/ProgressRing';
import { Stepper } from '../ui/Stepper';
import { limitSource, limitValue, usePlanLimit, userSetsLimit, type LimitKey } from '../plan/limits';
import { Toggle } from '../ui/Toggle';
import { ListGroup, ListItem, SectionHeader } from '../ui/Widgets';

/** Tone and session check-ins; the daily video limit has its own section. */
type ToneNudge = Exclude<
  NudgeType,
  'reel_limit' | 'reel_limit_near' | 'reel_limit_over' | 'screen_time' | 'screen_time_near' | 'screen_time_over'
>;

const ALL_NUDGE_TYPES: ToneNudge[] = [
  'brainrot',
  'low_mood',
  'distress',
  'rage_bait',
  'doom_news',
  'comparison',
  'long_session',
  'late_night',
  'in_bed',
  'winddown',
  'lying_day',
];
/** While only AI and brainrot are labelled, the other tone check-ins cannot fire, so they are hidden. */
const NUDGE_TYPES: ToneNudge[] = config.focusTwoLabels ? ['brainrot', 'long_session', 'late_night', 'in_bed', 'winddown', 'lying_day'] : ALL_NUDGE_TYPES;

/** The limit behind each check-in that has one, so the hint shows the number in use (plan or user). */
const NUDGE_LIMIT: Partial<Record<ToneNudge, LimitKey>> = {
  long_session: 'long_session_minutes',
  late_night: 'late_night_minutes',
  in_bed: 'in_bed_minutes',
  winddown: 'winddown_minutes',
  lying_day: 'lying_day_minutes',
};

const NUDGE_ICON: Record<NudgeType, LucideIcon> = {
  brainrot: Repeat,
  low_mood: CloudRain,
  distress: HeartHandshake,
  rage_bait: Flame,
  doom_news: Newspaper,
  comparison: Scale,
  long_session: Hourglass,
  late_night: Moon,
  reel_limit: Clapperboard,
  reel_limit_near: Clapperboard,
  reel_limit_over: Clapperboard,
  screen_time: Hourglass,
  screen_time_near: Hourglass,
  screen_time_over: Hourglass,
  in_bed: Moon,
  winddown: Sunset,
  lying_day: Sofa,
};

/**
 * The limits the user can change here. The daily plan sets them first (src/plan/limits.ts); a
 * change here makes that limit the user's own until they choose the plan's number again.
 * The two daily limits can be turned off (0); the brainrot box has its own switch below.
 */
type LimitRowDef = { key: LimitKey; step: number; min: number; max: number };
const LIMIT_ROWS: LimitRowDef[] = [
  { key: 'daily_videos', step: 10, min: 0, max: 500 },
  { key: 'daily_screen_minutes', step: 15, min: 0, max: 600 },
  { key: 'brainrot_minutes', step: 1, min: 5, max: 20 },
  { key: 'long_session_minutes', step: 5, min: 10, max: 60 },
  { key: 'late_night_minutes', step: 5, min: 5, max: 30 },
];

/**
 * Scrolling lying down, any videos (not only brainrot), by time of day: a box at night (21:00 to
 * 06:00) and in the hour before the usual bedtime, a sit-up note by day. Bounds as in limits.ts.
 */
const LYING_ROWS: LimitRowDef[] = [
  { key: 'in_bed_minutes', step: 1, min: 5, max: 20 },
  { key: 'winddown_minutes', step: 5, min: 5, max: 30 },
  { key: 'lying_day_minutes', step: 5, min: 15, max: 60 },
];

function LimitRow({ row }: { row: LimitRowDef }) {
  const { settings, update } = useApp();
  const l = t.limits;
  const value = limitValue(settings, row.key);
  const source = limitSource(settings, row.key);
  const planValue = settings.planLimits?.[row.key];
  const apply = async (patch: Partial<typeof settings> | null) => {
    if (!patch) return;
    for (const [k, v] of Object.entries(patch)) await update(k as keyof typeof settings, v as never);
  };
  const set = (v: number) => void apply(userSetsLimit(settings, row.key, v));
  const shown = value > 0 ? l.value[row.key](value) : t.reelLimit.off;
  const from = source === 'user' ? l.fromYou : source === 'plan' ? l.fromPlan : l.fromDefault;
  const spoken = l.spoken[row.key] ?? l.label[row.key];
  return (
    <View style={styles.stepRow}>
      <Stepper
        label={l.label[row.key]}
        hint={`${l.hint[row.key](config.reelWarnPercent)} ${from}`}
        valueText={shown}
        decrementLabel={l.fewer(spoken)}
        incrementLabel={l.more(spoken)}
        canDecrement={value > row.min}
        canIncrement={value < row.max}
        onDecrement={() => set(Math.max(row.min, value - row.step))}
        onIncrement={() => set(Math.min(row.max, value + row.step))}
      />
      {source === 'user' && planValue != null && planValue !== value ? (
        <Pressable
          onPress={() => void apply(usePlanLimit(settings, row.key))}
          accessibilityRole="button"
          accessibilityLabel={l.usePlan(l.value[row.key](planValue))}
          style={styles.usePlan}
        >
          <Text style={styles.usePlanText}>{l.usePlan(l.value[row.key](planValue))}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function when(ts: number): string {
  const d = new Date(ts);
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return dayKey(d) === dayKey(new Date()) ? time : `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${time}`;
}

/**
 * What you watch and how Vera checks in about it: today's video count against your limit,
 * the scrolling check-in switches, and the check-ins sent this week.
 */
export default function FeedScreen() {
  const { settings, update, dataVersion } = useApp();
  const [count, setCount] = useState<number | null>(null);
  const [brainrotToday, setBrainrotToday] = useState(0);
  const [recent, setRecent] = useState<NudgeLogEntry[]>([]);
  const f = t.feed;
  const r = t.reelLimit;
  const limit = settings.reelDailyLimit;

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      (async () => {
        const today = dayKey(new Date());
        try {
          const [agg] = await AccessibilityReader.getDailyAggregates(today, today);
          if (alive) {
            setCount(agg?.reels ?? 0);
            setBrainrotToday(Math.round(rotMinutes(agg)));
          }
        } catch {
          if (alive) setCount(null);
        }
        try {
          const log = await AccessibilityReader.getNudges(Date.now() - WEEK_MS);
          if (alive) setRecent(log.slice(0, 10));
        } catch {
          if (alive) setRecent([]);
        }
      })();
      return () => {
        alive = false;
      };
    }, [dataVersion]),
  );

  const over = limit > 0 && count != null && count >= limit;
  const status = count == null ? null : limit > 0 ? (over ? r.reached : r.left(limit - count)) : r.offHint;
  const rotLine = count != null && count > 0 ? f.brainrotToday(brainrotToday) : null;
  const heroA11y =
    count == null
      ? f.noCount
      : [limit > 0 ? r.a11y(count, limit) : r.noLimit(count), over ? r.reached : null, rotLine]
          .filter(Boolean)
          .join('. ');

  return (
    <Screen contentStyle={styles.content} fab>
      <View style={styles.headerText}>
        <Label>{f.kicker}</Label>
        <Text accessibilityRole="header" style={styles.title}>
          {f.title}
        </Text>
      </View>

      <Reveal index={0}>
        <NightCard>
          <View style={styles.hero} accessible accessibilityLabel={heroA11y}>
            <View style={styles.heroText}>
              <Text style={styles.heroLabel}>{r.today}</Text>
              {count == null ? (
                // No measured count: say so instead of showing a 0 that was never counted.
                <Text style={styles.heroEmpty}>{f.noCount}</Text>
              ) : (
                <>
                  <Text style={styles.heroFigure} numberOfLines={1} adjustsFontSizeToFit>
                    {count}
                  </Text>
                  <Text style={styles.heroStatus}>{status}</Text>
                  {rotLine ? <Text style={styles.heroSub}>{rotLine}</Text> : null}
                </>
              )}
            </View>
            {limit > 0 && count != null ? (
              <ProgressRing progress={(count ?? 0) / limit} size={96} stroke={9} track={color.nightLine}>
                <Text style={styles.ringText}>{limit}</Text>
                <Text style={styles.ringSub}>{f.limitWord}</Text>
              </ProgressRing>
            ) : null}
          </View>
        </NightCard>
      </Reveal>

      <Reveal index={1} style={styles.gap}>
        <View style={styles.sectionHead}>
          <SectionHeader title={f.limits} />
          <Label>{f.limitsHint}</Label>
        </View>
        {/* A plain card, not ListGroup: its dividers are inset for icon rows and these rows have none. */}
        <Card pad={0}>
          {LIMIT_ROWS.map((row, i) => (
            <View key={row.key} style={i > 0 && styles.rowRule}>
              <LimitRow row={row} />
            </View>
          ))}
        </Card>
        {/* Not sure which number fits: Lumi can look at the week and suggest one (the user still confirms). */}
        <AskLumiRow question={feedPrompt(over)} />
        <View style={styles.sectionHead}>
          <SectionHeader title={f.lyingDown} />
          <Label>{f.lyingDownHint}</Label>
        </View>
        <Card pad={0}>
          {LYING_ROWS.map((row, i) => (
            <View key={row.key} style={i > 0 && styles.rowRule}>
              <LimitRow row={row} />
            </View>
          ))}
        </Card>
      </Reveal>

      <Reveal index={2} style={styles.gap}>
        <View style={styles.sectionHead}>
          <SectionHeader title={t.nudges.section} />
          <Label>{t.nudges.hint}</Label>
        </View>
        <ListGroup>
          <ListItem
            icon={HeartHandshake}
            fg={color.primaryInk}
            bg={color.primarySoft}
            title={t.nudges.master}
            subtitle={t.nudges.masterHint}
            right={
              <Toggle
                accessibilityLabel={t.nudges.master}
                value={settings.nudgesEnabled}
                onValueChange={(v) => void update('nudgesEnabled', v)}
              />
            }
          />
          {NUDGE_TYPES.map((k) => (
            <ListItem
              key={k}
              icon={NUDGE_ICON[k]}
              fg={color.screen}
              bg={color.screenSoft}
              title={t.nudges.labels[k]}
              subtitle={t.nudges.hints[k](
                k === 'brainrot'
                  ? effectiveBrainrotLimit(settings)
                  : NUDGE_LIMIT[k]
                    ? limitValue(settings, NUDGE_LIMIT[k]!)
                    : (config.nudgeThresholds as Record<string, number>)[k] ?? 0,
              )}
              right={
                <Toggle
                  accessibilityLabel={t.nudges.labels[k]}
                  value={!settings.nudgesOff.includes(k)}
                  disabled={!settings.nudgesEnabled}
                  onValueChange={(v) =>
                    void update('nudgesOff', v ? settings.nudgesOff.filter((x) => x !== k) : [...settings.nudgesOff, k])
                  }
                />
              }
            />
          ))}
        </ListGroup>
      </Reveal>

      <Reveal index={3} style={styles.gap}>
        <SectionHeader title={f.recent} />
        {recent.length === 0 ? (
          <Card>
            <Body tone="ink2">{f.recentEmpty}</Body>
          </Card>
        ) : (
          <ListGroup>
            {recent.map((n) => (
              <ListItem
                key={`${n.ts}-${n.type}`}
                icon={NUDGE_ICON[n.type] ?? HeartHandshake}
                fg={color.screen}
                bg={color.screenSoft}
                title={f.recentLabels[n.type] ?? n.type}
                subtitle={when(n.ts)}
              />
            ))}
          </ListGroup>
        )}
      </Reveal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg },
  headerText: { gap: space['3xs'] },
  title: { fontFamily: font.display, fontSize: 40, lineHeight: 46, color: color.ink, letterSpacing: -0.8 },
  gap: { gap: space.sm },
  sectionHead: { gap: space['2xs'] },
  stepRow: { paddingHorizontal: space.md },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.hairline },
  usePlan: { minHeight: hitTarget, justifyContent: 'center', alignSelf: 'flex-start', marginTop: -space.xs },
  usePlanText: { fontFamily: font.bodyMedium, fontSize: text.sm, color: color.primaryInk },
  hero: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  heroText: { flex: 1, gap: space['3xs'] },
  heroLabel: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.onNightMuted },
  heroFigure: {
    fontFamily: font.hero,
    fontSize: 64,
    lineHeight: 70,
    color: color.onNight,
    fontVariant: ['tabular-nums'],
    letterSpacing: -2,
  },
  heroStatus: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryGlow },
  heroSub: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.onNightMuted },
  heroEmpty: {
    fontFamily: font.body,
    fontSize: text.body,
    lineHeight: leading.body,
    color: color.onNight,
    marginTop: space['2xs'],
  },
  ringText: { fontFamily: font.displayMedium, fontSize: text.md, color: color.onNight, fontVariant: ['tabular-nums'] },
  ringSub: { fontFamily: font.body, fontSize: text.xs, color: color.onNightMuted },
});
