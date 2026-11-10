import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

import AccessibilityReader, { type NudgeLogEntry, type NudgeType } from '../../modules/accessibility-reader';
import { config } from '../config';
import { t } from '../i18n';
import { effectiveBrainrotLimit, rotMinutes } from '../plan/brainrot';
import { useApp } from '../state/AppState';
import { dayKey } from '../streak/dayKey';
import { color, font, leading, space, text } from '../theme';
import { Body, Label, Screen } from '../ui';
import { Reveal } from '../ui/Atmosphere';
import { NightCard } from '../ui/NightCard';
import { ProgressRing } from '../ui/ProgressRing';
import { Stepper } from '../ui/Stepper';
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
];
/** While only AI and brainrot are labelled, the other tone check-ins cannot fire, so they are hidden. */
const NUDGE_TYPES: ToneNudge[] = config.focusTwoLabels ? ['brainrot', 'long_session', 'late_night'] : ALL_NUDGE_TYPES;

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
};

const REEL_LIMIT_STEP = 10;
const REEL_LIMIT_MAX = 500;
const SCREEN_LIMIT_STEP = 15;
const SCREEN_LIMIT_MAX = 600;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function when(ts: number): string {
  const d = new Date(ts);
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return dayKey(d) === dayKey(new Date()) ? time : `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${time}`;
}

/**
 * What you watch and how Sukoon checks in about it: today's video count against your limit,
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
  const screenLimit = settings.screenTimeDailyLimit;
  const st = t.screenLimit;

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

  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.headerText}>
        <Label>{f.kicker}</Label>
        <Text accessibilityRole="header" style={styles.title}>
          {f.title}
        </Text>
      </View>

      <Reveal index={0}>
        <NightCard>
          <View
            style={styles.hero}
            accessible
            accessibilityLabel={count == null ? f.noCount : limit > 0 ? r.a11y(count, limit) : r.noLimit(count)}
          >
            <View style={styles.heroText}>
              <Text style={styles.heroLabel}>{r.today}</Text>
              <Text style={styles.heroFigure}>{count ?? 0}</Text>
              <Text style={styles.heroSub}>
                {count == null ? f.noCount : limit > 0 ? (over ? r.reached : r.left(limit - count)) : r.offHint}
              </Text>
              {count != null && count > 0 ? <Text style={styles.heroSub}>{f.brainrotToday(brainrotToday)}</Text> : null}
            </View>
            {limit > 0 ? (
              <ProgressRing progress={(count ?? 0) / limit} size={96} stroke={9} track={color.nightLine}>
                <Text style={styles.ringText}>{limit}</Text>
                <Text style={styles.ringSub}>{f.limitWord}</Text>
              </ProgressRing>
            ) : null}
          </View>
        </NightCard>
      </Reveal>

      <Reveal index={1} style={styles.gap}>
        <SectionHeader title={f.limits} />
        <Body tone="ink2">{f.limitsHint}</Body>
        <ListGroup>
          <View style={styles.stepRow}>
            <Stepper
              label={r.label}
              hint={limit > 0 ? r.warnHint(config.reelWarnPercent) : r.offHint}
              valueText={limit > 0 ? String(limit) : r.off}
              decrementLabel={r.fewer}
              incrementLabel={r.more}
              canDecrement={limit > 0}
              canIncrement={limit < REEL_LIMIT_MAX}
              onDecrement={() => void update('reelDailyLimit', Math.max(0, limit - REEL_LIMIT_STEP))}
              onIncrement={() => void update('reelDailyLimit', Math.min(REEL_LIMIT_MAX, limit + REEL_LIMIT_STEP))}
            />
          </View>
          <View style={styles.stepRow}>
            <Stepper
              label={st.label}
              hint={screenLimit > 0 ? st.warnHint(config.reelWarnPercent) : st.offHint}
              valueText={screenLimit > 0 ? st.value(screenLimit) : r.off}
              decrementLabel={st.fewer}
              incrementLabel={st.more}
              canDecrement={screenLimit > 0}
              canIncrement={screenLimit < SCREEN_LIMIT_MAX}
              onDecrement={() => void update('screenTimeDailyLimit', Math.max(0, screenLimit - SCREEN_LIMIT_STEP))}
              onIncrement={() =>
                void update('screenTimeDailyLimit', Math.min(SCREEN_LIMIT_MAX, screenLimit + SCREEN_LIMIT_STEP))
              }
            />
          </View>
        </ListGroup>
      </Reveal>

      <Reveal index={2} style={styles.gap}>
        <SectionHeader title={t.nudges.section} />
        <Body tone="ink2">{t.nudges.hint}</Body>
        <ListGroup>
          <ListItem
            icon={HeartHandshake}
            fg={color.brassInk}
            bg={color.brassSoft}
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
              subtitle={t.nudges.hints[k](k === 'brainrot' ? effectiveBrainrotLimit(settings) : config.nudgeThresholds[k])}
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
          <Body tone="ink2">{f.recentEmpty}</Body>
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
  headerText: { gap: 2 },
  title: { fontFamily: font.display, fontSize: 40, lineHeight: 46, color: color.ink, letterSpacing: -0.8 },
  gap: { gap: space.sm },
  stepRow: { paddingHorizontal: space.md },
  hero: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  heroText: { flex: 1, gap: 2 },
  heroLabel: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.onNightMuted },
  heroFigure: {
    fontFamily: font.hero,
    fontSize: 64,
    lineHeight: 70,
    color: color.onNight,
    fontVariant: ['tabular-nums'],
    letterSpacing: -2,
  },
  heroSub: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.brassGlow },
  ringText: { fontFamily: font.displayMedium, fontSize: text.md, color: color.onNight, fontVariant: ['tabular-nums'] },
  ringSub: { fontFamily: font.body, fontSize: text.xs, color: color.onNightMuted },
});
