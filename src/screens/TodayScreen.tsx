import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Activity,
  Apple,
  Check,
  CigaretteOff,
  Clapperboard,
  Clock,
  Repeat,
  Footprints,
  MessageCircle,
  Moon,
  Smartphone,
  Sparkles,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

import AccessibilityReader from '../../modules/accessibility-reader';
import { getActionsForDay, getPlanDays, setActionDone, type ActionRow } from '../db/actions';
import { getDailyHealth } from '../db/health';
import { openHealthSettings, stepsShared } from '../health';
import { pushActions } from '../sync/actions';
import { getPlanForDay } from '../db/plans';
import type { DayMeasures } from '../plan/dayMetrics';
import { DIRECTION } from '../plan/targets';
import { recomputeStreak } from '../db/streak';
import { t } from '../i18n';
import { navigationRef } from '../navigation/types';
import { dayKey } from '../streak/dayKey';
import { rescheduleNotifications } from '../streak/notifications';
import { buildStrip, type StreakState, type StripDay } from '../streak/streakEngine';
import { ensureTodayActions } from '../sync';
import { useApp } from '../state/AppState';
import { color, font, goalTint, hitTarget, leading, space, text, tracking, type GoalKey } from '../theme';
import { Body, EmptyState, ErrorState, Label, Screen, Skeleton } from '../ui';
import { LogoMark } from '../ui/Logo';
import { MascotTip } from '../ui/MascotTip';
import type { MascotPose } from '../ui/MascotImage';
import { loadBrainrotToday, type BrainrotToday } from '../plan/brainrotToday';
import { limitValue } from '../plan/limits';
import { Reveal } from '../ui/Atmosphere';
import { Card } from '../ui/Card';
import { IconBadge } from '../ui/IconBadge';
import { StreakHero, type DayProgress } from '../ui/StreakHero';
import { Chip, ListGroup, ListItem, SectionHeader, StatTile, TileGrid } from '../ui/Widgets';
import { BreaksToday } from './today/BreaksToday';
import { VerseToday } from './today/VerseToday';

const GOAL_ICON: Record<GoalKey, LucideIcon> = {
  movement: Activity,
  sleep: Moon,
  nutrition: Apple,
  smoking: CigaretteOff,
  screen_time: Smartphone,
};

type Loaded = {
  actions: ActionRow[];
  state: StreakState;
  strip: StripDay[];
  /** Planned and done actions per day for the week strip. */
  progress: Record<string, DayProgress>;
  note: string;
  screenMin: number | null;
  steps: number | null;
  /** Step access is given but no app shares steps with Health Connect (Samsung Health needs allowing). */
  stepsNotShared: boolean;
  reels: number | null;
  /** Today's brainrot videos and minutes, and the open session. */
  rot: BrainrotToday;
  /** Today's readings for measurable tasks (whole-phone screen time comes only from here). */
  measures: DayMeasures;
};

type View_ = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; data: Loaded };

async function todayNumbers(
  day: string,
  readSteps: boolean,
): Promise<{ screenMin: number | null; steps: number | null; stepsNotShared: boolean; reels: number | null }> {
  let screenMin: number | null = null;
  let reels: number | null = null;
  let steps: number | null = null;
  try {
    const [agg] = await AccessibilityReader.getDailyAggregates(day, day);
    if (agg) {
      // Same rounding as Insights (per app, then summed), so both screens show one number.
      screenMin = Object.values(agg.screenTime ?? {}).reduce((sum, s) => sum + Math.round(s?.minutes ?? 0), 0);
      reels = agg.reels;
    }
  } catch {
    // No usage access yet.
  }
  let stepsNotShared = false;
  if (readSteps) {
    try {
      const [h] = await getDailyHealth(day, day);
      steps = h?.steps ?? null;
    } catch {
      // Health not connected.
    }
    stepsNotShared = steps == null && (await stepsShared()) === false;
  }
  return { screenMin, steps, stepsNotShared, reels };
}

export default function TodayScreen() {
  const { dataVersion, bumpData, runCycle, settings } = useApp();
  const navigation = useNavigation();
  const [view, setView] = useState<View_>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [restored, setRestored] = useState<number | null>(null);
  const prevStatus = useRef<StreakState['status'] | null>(null);

  const load = useCallback(async () => {
    try {
      const today = dayKey(new Date());
      if (settings.goals.length > 0) await ensureTodayActions();
      const [actions, result, plan, nums, deviceMin, rot, pastDays] = await Promise.all([
        getActionsForDay(today),
        recomputeStreak(),
        getPlanForDay(today),
        todayNumbers(today, settings.sources.health && settings.health.steps),
        AccessibilityReader.getDeviceScreenTime(today).catch(() => null),
        loadBrainrotToday(today),
        getPlanDays(today, 7).catch(() => []),
      ]);
      const progress: Record<string, DayProgress> = {};
      for (const p of pastDays) progress[p.day] = { done: p.done ?? 0, planned: p.planned };
      progress[today] = { done: actions.filter((a) => a.done_at != null).length, planned: actions.length };
      const source = actions[0]?.source;
      const note = plan?.plan.note || (source === 'starter' ? t.starter.note : '');
      setView({
        kind: 'ready',
        data: {
          actions,
          state: result.state,
          strip: buildStrip(result.outcomes, today),
          progress,
          note,
          ...nums,
          rot,
          measures: {
            steps: nums.steps,
            short_video_minutes: nums.screenMin,
            screen_time_minutes: deviceMin != null ? Math.round(deviceMin) : null,
          },
        },
      });
      prevStatus.current = result.state.status;
    } catch {
      setView({ kind: 'error' });
    }
  }, [settings.goals.length, settings.sources.health, settings.health.steps]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load, dataVersion]),
  );

  const toggle = async (a: ActionRow) => {
    const wasPaused = prevStatus.current === 'paused';
    await setActionDone(a.id, a.done_at == null);
    // Saved to the account at once, so the tick survives logging out or a new phone.
    void pushActions([a.day]);
    const result = await recomputeStreak();
    if (wasPaused && result.state.status === 'active') setRestored(result.state.current);
    else setRestored(null);
    await load();
    void rescheduleNotifications();
    bumpData();
  };

  const onRefresh = async () => {
    setRefreshing(true);
    // Pull to refresh asks for today's plan at once, even while waiting after a busy Gemini.
    await runCycle({ force: true });
    setRefreshing(false);
  };

  const now = new Date();
  const dateLine = now.toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh} contentStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Label>{dateLine}</Label>
          <Text accessibilityRole="header" style={styles.greeting}>
            {t.today.greeting(now.getHours())}
          </Text>
        </View>
        <LogoMark size={44} tile />
      </View>

      {view.kind === 'loading' ? (
        <LoadingState />
      ) : view.kind === 'error' ? (
        <Card>
          <ErrorState
            title={t.today.errorTitle}
            body={t.today.errorBody}
            retryLabel={t.common.tryAgain}
            onRetry={() => {
              setView({ kind: 'loading' });
              void load();
            }}
          />
        </Card>
      ) : (
        <Ready
          data={view.data}
          restored={restored}
          expanded={expanded}
          onExpand={(id) => setExpanded((cur) => (cur === id ? null : id))}
          onToggle={toggle}
          onChooseGoals={() => navigation.navigate('EditGoals' as never)}
          goals={settings.goals as GoalKey[]}
          onInsights={() => navigation.navigate('Insights' as never)}
          reelLimit={settings.reelDailyLimit}
          brainrotLimit={limitValue(settings, 'brainrot_minutes')}
          onFeed={() => navigation.navigate('Feed' as never)}
          onTalk={() => navigationRef.navigate('Lumi', { entry: 'today' })}
        />
      )}
    </Screen>
  );
}

function LoadingState() {
  return (
    <View style={styles.gap} accessibilityLabel={t.common.loading} accessibilityRole="progressbar">
      <Skeleton height={250} />
      <Skeleton height={88} />
      <Skeleton height={88} />
      <Skeleton height={88} />
    </View>
  );
}

function Ready({
  data,
  restored,
  expanded,
  onExpand,
  onToggle,
  onChooseGoals,
  onInsights,
  reelLimit,
  brainrotLimit,
  onFeed,
  onTalk,
  goals,
}: {
  data: Loaded;
  restored: number | null;
  expanded: string | null;
  onExpand: (id: string) => void;
  onToggle: (a: ActionRow) => void;
  onChooseGoals: () => void;
  onInsights: () => void;
  reelLimit: number;
  brainrotLimit: number;
  onFeed: () => void;
  onTalk: () => void;
  goals: GoalKey[];
}) {
  const { state, strip, progress, actions, note, screenMin, steps, stepsNotShared, reels, measures, rot } = data;
  const paused = state.status === 'paused';
  const doneCount = actions.filter((a) => a.done_at != null).length;
  const untilDay = state.repairUntilDay ? weekdayName(state.repairUntilDay) : null;

  // Lumi says one thing at a time: repair, a restored streak, a milestone, then the day's nudge.
  const m = t.today.mascot;
  const late = new Date().getHours() >= 20;
  const milestone = state.milestoneToday;
  let tip: string | null = null;
  let tipDetail: string | undefined;
  // Gentle poses only: nothing that reads as guilt.
  let tipPose: MascotPose = 'happy';
  if (paused) {
    tip = m.repair(state.pausedStreak);
    tipDetail = untilDay ? t.today.repairUntil(untilDay) : undefined;
  } else if (restored != null) {
    tip = t.today.restored(restored);
    tipPose = 'joy';
  } else if (milestone) {
    tip = t.today.milestoneBody[milestone] ?? t.today.milestoneTitle(milestone);
    tipPose = 'celebrate';
  } else if (actions.length > 0) {
    tip =
      doneCount === actions.length
        ? m.allDone
        : doneCount > 0
          ? m.counted
          : state.current > 0
            ? m.keep(state.current)
            : m.start;
    tipDetail = doneCount === 0 && late ? m.lateDetail : undefined;
    tipPose =
      doneCount === actions.length
        ? 'celebrate'
        : doneCount === 0 && late
          ? 'sleepy'
          : state.current >= 3
            ? 'proud'
            : 'happy';
  }
  const hasCapture = reels != null;
  const rotOver = rot.session.active && rot.session.brainrotMinutes >= brainrotLimit;
  const reelsOver = reelLimit > 0 && (reels ?? 0) >= reelLimit;

  return (
    <View style={styles.gap}>
      <Reveal index={0}>
        <StreakHero state={state} strip={strip} done={doneCount} total={actions.length} progress={progress} />
      </Reveal>

      {tip ? (
        <Reveal index={1}>
          <MascotTip
            message={tip}
            detail={tipDetail}
            pose={tipPose}
            tone={paused || restored != null ? 'accent' : 'surface'}
            bob={!paused && restored == null && !!milestone}
            onPress={onTalk}
            actionLabel={t.lumi.entry.talk}
            accessibilityHint={t.lumi.entry.todayHint}
          />
        </Reveal>
      ) : (
        // Nothing to say right now: the chat is still one tap away.
        <Reveal index={1}>
          <ListGroup>
            <ListItem
              icon={MessageCircle}
              fg={color.primaryInk}
              bg={color.primarySoft}
              title={t.lumi.entry.talk}
              subtitle={t.lumi.entry.todayRow}
              onPress={onTalk}
              chevron
            />
          </ListGroup>
        </Reveal>
      )}

      {/* The opt-in daily verse (src/faith); nothing renders unless the user chose it. */}
      <VerseToday
        revealIndex={1}
        streakPaused={paused}
        brainrotHigh={hasCapture && rot.minutes >= brainrotLimit}
        dayComplete={actions.length > 0 && doneCount === actions.length}
      />

      {actions.length === 0 ? (
        <Reveal index={2} style={[styles.sectionHead, styles.gap]}>
          <SectionHeader title={t.today.actionsTitle} />
          <Card>
            {/* Lumi appears once per screen: here only when Lumi has nothing else to say. */}
            <EmptyState
              mascot={!tip}
              title={t.today.emptyTitle}
              body={goals.length > 0 ? t.today.emptyBodyGoals : t.today.emptyBody}
              actionLabel={goals.length > 0 ? t.today.editGoals : t.today.emptyAction}
              onAction={onChooseGoals}
            />
          </Card>
        </Reveal>
      ) : (
        <Reveal index={2} style={styles.sectionHead}>
          <SectionHeader title={t.today.actionsTitle} action={t.today.editGoals} onAction={onChooseGoals} />
          {goals.length > 0 ? <GoalChips goals={goals} actions={actions} /> : null}
          {note ? <Label accessibilityLabel={`${t.today.planNote}: ${note}`}>{note}</Label> : null}
        </Reveal>
      )}

      {actions.length === 0 ? null : (
        <View style={styles.list}>
          {actions.map((a, i) => (
            <Reveal key={a.id} index={i + 3}>
              <ActionCard
                action={a}
                open={expanded === a.id}
                onExpand={() => onExpand(a.id)}
                onToggle={() => onToggle(a)}
                measures={measures}
              />
            </Reveal>
          ))}
        </View>
      )}

      <Reveal index={actions.length + 3} style={styles.gap}>
        <SectionHeader title={t.today.soFar} action={t.today.seeInsights} onAction={onInsights} />
        <TileGrid>
          <StatTile
            icon={Clapperboard}
            fg={reelsOver ? color.accentInk : color.screen}
            bg={reelsOver ? color.accentSoft : color.screenSoft}
            label={t.reelLimit.today}
            value={reels != null ? String(reels) : t.today.noReading}
            unit={reels != null && reelLimit > 0 ? t.today.ofLimit(reelLimit) : undefined}
            onPress={onFeed}
          />
          <StatTile
            icon={Clock}
            fg={color.screen}
            bg={color.screenSoft}
            label={t.today.screenTimeTile}
            value={screenMin != null ? String(screenMin) : t.today.noReading}
            unit={screenMin != null ? t.today.minUnit : undefined}
            onPress={onInsights}
          />
          <StatTile
            icon={Repeat}
            fg={rotOver ? color.accentInk : color.screen}
            bg={rotOver ? color.accentSoft : color.screenSoft}
            label={t.today.brainrotTile}
            // No capture row for today means nothing was measured, so no zero either.
            value={hasCapture ? String(rot.minutes) : t.today.noReading}
            unit={hasCapture ? t.today.minUnit : undefined}
            caption={hasCapture ? t.today.brainrotCaption(rot.videos) : undefined}
            onPress={onInsights}
          />
          {steps != null || stepsNotShared ? (
            <StatTile
              icon={Footprints}
              fg={color.nutrition}
              bg={color.nutritionSoft}
              label={t.today.stepsTile}
              value={steps != null ? steps.toLocaleString() : t.today.noReading}
              // Nothing reaches Health Connect: say so and open it, where the step app can be allowed.
              caption={stepsNotShared ? t.today.stepsNotShared : undefined}
              accessibilityLabel={stepsNotShared ? `${t.today.stepsTile}: ${t.today.stepsNotShared}. ${t.today.stepsNotSharedHint}` : undefined}
              onPress={stepsNotShared ? openHealthSettings : onInsights}
            />
          ) : null}
        </TileGrid>
      </Reveal>
      {/* Lumi's breaks: Lumi's pick for this moment plus the other games (src/screens/today). */}
      <Reveal index={actions.length + 4} style={styles.gap}>
        <BreaksToday />
      </Reveal>
    </View>
  );
}

/**
 * The user's goals as one slim row of chips under the plan header. A goal gets a check once one
 * of its actions is done today. Editing is the header's Edit link.
 */
function GoalChips({ goals, actions }: { goals: GoalKey[]; actions: ActionRow[] }) {
  const doneBy = new Set(actions.filter((a) => a.done_at != null).map((a) => a.behavior));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.goalRow}>
      {goals.map((g) => {
        const done = doneBy.has(g);
        const tint = goalTint[g];
        const label = t.behaviors[g]?.label ?? g;
        return (
          <Chip
            key={g}
            icon={done ? Check : GOAL_ICON[g]}
            label={label}
            fg={done ? color.onPrimary : tint.fg}
            bg={done ? color.primary : tint.bg}
          />
        );
      })}
    </ScrollView>
  );
}

/** One line on a measurable task: how far along it is, from today's readings or the stored one. */
function targetLine(action: ActionRow, measures: DayMeasures): string | null {
  if (!action.metric || action.target == null) return null;
  const tt = t.today.target;
  const live = measures[action.metric] ?? action.measured ?? null;
  if (DIRECTION[action.metric] === 'min') {
    return live != null ? tt.steps(live, action.target) : tt.stepsGoal(action.target);
  }
  const label = action.metric === 'short_video_minutes' ? tt.shortVideo : tt.screen;
  if (live == null) return tt.limitOnly(label, action.target);
  return live > action.target ? tt.over(label, live, action.target) : tt.soFar(label, live, action.target);
}

function ActionCard({
  action,
  open,
  onExpand,
  onToggle,
  measures,
}: {
  action: ActionRow;
  open: boolean;
  onExpand: () => void;
  onToggle: () => void;
  measures: DayMeasures;
}) {
  const done = action.done_at != null;
  const goal = (action.behavior in goalTint ? action.behavior : 'movement') as GoalKey;
  const tint = goalTint[goal];
  const Icon = GOAL_ICON[goal];
  const progress = targetLine(action, measures);

  return (
    <Card
      onPress={onExpand}
      accessibilityLabel={t.today.actionA11y(action.title, action.minutes, done)}
      accessibilityHint={t.today.tapForWhy}
      accessibilityState={{ expanded: open }}
      // A done task stays a raised white card; the check, the struck-through title and the chip mark it done.
      tone="surface"
    >
      <View style={styles.actionLine}>
        <IconBadge icon={Icon} fg={tint.fg} bg={tint.bg} size={44} />
        <View style={styles.actionText}>
          <Text style={[styles.actionTitle, done && styles.actionTitleDone]}>{action.title}</Text>
          <View style={styles.chips}>
            <Chip icon={Clock} label={t.today.actionMinutes(action.minutes)} />
            {done && action.auto_done === 1 ? <Chip icon={Sparkles} label={t.today.autoDone} /> : null}
          </View>
          {progress ? <Label tone="ink2">{progress}</Label> : null}
        </View>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={done ? t.today.undoA11y(action.title) : t.today.markDoneA11y(action.title)}
          accessibilityState={{ checked: done }}
          onPress={onToggle}
          hitSlop={6}
          style={({ pressed }) => [styles.check, done && styles.checkOn, pressed && styles.pressed]}
        >
          <Check size={22} color={done ? color.onPrimary : color.rule} strokeWidth={3} />
        </Pressable>
      </View>
      {open ? (
        <View style={styles.detail}>
          {action.why ? (
            <View style={styles.detailBlock}>
              <Label tone="primary">{t.today.why}</Label>
              <Body tone="ink2">{action.why}</Body>
            </View>
          ) : null}
          {action.technique ? (
            <View style={styles.detailBlock}>
              <Label tone="primary">{t.today.technique}</Label>
              <Body tone="ink2">{action.technique}</Body>
            </View>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

function weekdayName(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'long',
  });
}

const styles = StyleSheet.create({
  content: { gap: space.md },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    marginBottom: space['2xs'],
  },
  headerText: { flex: 1, gap: space['3xs'] },
  greeting: {
    fontFamily: font.display,
    fontSize: text.title,
    lineHeight: leading.title,
    color: color.ink,
    letterSpacing: tracking.title,
  },
  gap: { gap: space.md },
  sectionHead: { gap: space['2xs'], marginTop: space.xs },
  list: { gap: space.sm },
  actionLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  actionText: { flex: 1, gap: space.xs },
  actionTitle: {
    fontFamily: font.bodyMedium,
    fontSize: text.body,
    lineHeight: leading.body,
    color: color.ink,
  },
  actionTitleDone: { color: color.muted, textDecorationLine: 'line-through' },
  chips: { flexDirection: 'row', gap: space['2xs'], flexWrap: 'wrap' },
  check: {
    width: hitTarget,
    height: hitTarget,
    borderRadius: hitTarget / 2,
    borderWidth: 2,
    // primaryInk keeps the empty ring above 3:1 on the card, so it reads as something to tap.
    borderColor: color.primaryInk,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
  },
  checkOn: { backgroundColor: color.primary, borderColor: color.primary },
  pressed: { opacity: 0.75 },
  detail: {
    marginTop: space.md,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.rule,
    gap: space.sm,
  },
  detailBlock: { gap: space['3xs'] },
  goalRow: { gap: space.xs, paddingVertical: space['2xs'], paddingEnd: space.md },
});
