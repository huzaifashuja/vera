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
  Footprints,
  HeartHandshake,
  Moon,
  Smartphone,
  Sparkles,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

import AccessibilityReader from '../../modules/accessibility-reader';
import { getActionsForDay, setActionDone, type ActionRow } from '../db/actions';
import { getDailyHealth } from '../db/health';
import { getPlanForDay } from '../db/plans';
import type { DayMeasures } from '../plan/dayMetrics';
import { DIRECTION } from '../plan/targets';
import { recomputeStreak } from '../db/streak';
import { t } from '../i18n';
import { dayKey } from '../streak/dayKey';
import { rescheduleNotifications } from '../streak/notifications';
import { buildStrip, type StreakState, type StripDay } from '../streak/streakEngine';
import { ensureTodayActions } from '../sync';
import { useApp } from '../state/AppState';
import { color, font, goalTint, hitTarget, leading, radius, space, text, type GoalKey } from '../theme';
import { Body, EmptyState, ErrorState, Label, MascotImage, ProgressBar, Screen, Skeleton } from '../ui';
import { LogoMark } from '../ui/Logo';
import { MascotTip } from '../ui/MascotTip';
import { Reveal } from '../ui/Atmosphere';
import { Card } from '../ui/Card';
import { IconBadge } from '../ui/IconBadge';
import { StreakHero } from '../ui/StreakHero';
import { Chip, SectionHeader, StatTile, TileGrid } from '../ui/Widgets';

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
  note: string;
  screenMin: number | null;
  steps: number | null;
  reels: number | null;
  /** Today's readings for measurable tasks (whole-phone screen time comes only from here). */
  measures: DayMeasures;
};

type View_ = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; data: Loaded };

async function todayNumbers(
  day: string,
): Promise<{ screenMin: number | null; steps: number | null; reels: number | null }> {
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
  try {
    const [h] = await getDailyHealth(day, day);
    steps = h?.steps ?? null;
  } catch {
    // Health not connected.
  }
  return { screenMin, steps, reels };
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
      const [actions, result, plan, nums, deviceMin] = await Promise.all([
        getActionsForDay(today),
        recomputeStreak(),
        getPlanForDay(today),
        todayNumbers(today),
        AccessibilityReader.getDeviceScreenTime(today).catch(() => null),
      ]);
      const source = actions[0]?.source;
      const note = plan?.plan.note || (source === 'starter' ? t.starter.note : '');
      setView({
        kind: 'ready',
        data: {
          actions,
          state: result.state,
          strip: buildStrip(result.outcomes, today),
          note,
          ...nums,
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
  }, [settings.goals.length]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load, dataVersion]),
  );

  const toggle = async (a: ActionRow) => {
    const wasPaused = prevStatus.current === 'paused';
    await setActionDone(a.id, a.done_at == null);
    const result = await recomputeStreak();
    if (wasPaused && result.state.status === 'active') setRestored(result.state.current);
    else setRestored(null);
    await load();
    void rescheduleNotifications();
    bumpData();
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await runCycle();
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
          onFeed={() => navigation.navigate('Feed' as never)}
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
  onFeed,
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
  onFeed: () => void;
  goals: GoalKey[];
}) {
  const { state, strip, actions, note, screenMin, steps, reels, measures } = data;
  const paused = state.status === 'paused';
  const doneCount = actions.filter((a) => a.done_at != null).length;
  const untilDay = state.repairUntilDay ? weekdayName(state.repairUntilDay) : null;

  const m = t.today.mascot;
  const late = new Date().getHours() >= 20;
  const tip = paused
    ? m.repair(state.pausedStreak)
    : actions.length > 0 && doneCount === actions.length
      ? m.allDone
      : doneCount > 0
        ? m.counted
        : state.current > 0
          ? m.keep(state.current)
          : m.start;
  const tipDetail = !paused && doneCount === 0 && late && actions.length > 0 ? m.lateDetail : undefined;

  return (
    <View style={styles.gap}>
      <Reveal index={0}>
        <StreakHero state={state} strip={strip} done={doneCount} total={actions.length} />
      </Reveal>

      {actions.length > 0 ? (
        <Reveal index={1}>
          <MascotTip message={tip} detail={tipDetail} tone={paused ? 'rose' : 'surface'} />
        </Reveal>
      ) : null}

      {paused ? (
        <Card tone="rose" flat>
          <View style={styles.banner}>
            <IconBadge icon={HeartHandshake} fg={color.night} bg={color.rose} size={40} />
            <View style={styles.bannerText}>
              <Body>{t.today.repairBanner(state.pausedStreak)}</Body>
              {untilDay ? <Label tone="ink2">{t.today.repairUntil(untilDay)}</Label> : null}
            </View>
          </View>
        </Card>
      ) : null}

      {restored != null ? (
        <Card tone="rose" flat>
          <View style={styles.banner}>
            <IconBadge icon={Sparkles} fg={color.night} bg={color.rose} size={40} />
            <Body style={styles.bannerText}>{t.today.restored(restored)}</Body>
          </View>
        </Card>
      ) : null}

      {state.milestoneToday ? (
        <Card>
          <View style={styles.banner}>
            <MascotImage size={72} />
            <View style={styles.bannerText}>
              <Text style={styles.milestoneTitle}>{t.today.milestoneTitle(state.milestoneToday)}</Text>
              <Body tone="ink2">{t.today.milestoneBody[state.milestoneToday] ?? ''}</Body>
            </View>
          </View>
        </Card>
      ) : null}

      <Reveal index={1} style={styles.sectionHead}>
        <SectionHeader title={t.today.actionsTitle} action={t.today.editGoals} onAction={onChooseGoals} />
        {goals.length > 0 ? <GoalChips goals={goals} actions={actions} /> : null}
        {note ? <Label accessibilityLabel={`${t.today.planNote}: ${note}`}>{note}</Label> : null}
      </Reveal>

      {actions.length === 0 ? (
        <Card>
          <EmptyState
            mascot
            title={t.today.emptyTitle}
            body={t.today.emptyBody}
            actionLabel={t.today.emptyAction}
            onAction={onChooseGoals}
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {actions.map((a, i) => (
            <Reveal key={a.id} index={i + 2}>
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

      <Reveal index={actions.length + 2} style={styles.gap}>
        <SectionHeader title={t.today.soFar} action={t.today.seeInsights} onAction={onInsights} />
        <TileGrid>
          <StatTile
            icon={Clapperboard}
            fg={reelLimit > 0 && (reels ?? 0) >= reelLimit ? color.roseInk : color.screen}
            bg={reelLimit > 0 && (reels ?? 0) >= reelLimit ? color.roseSoft : color.screenSoft}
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
          {steps != null ? (
            <StatTile
              icon={Footprints}
              fg={color.nutrition}
              bg={color.nutritionSoft}
              label={t.today.stepsTile}
              value={steps.toLocaleString()}
              onPress={onInsights}
            />
          ) : null}
        </TileGrid>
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
            fg={done ? color.onBrass : tint.fg}
            bg={done ? color.brass : tint.bg}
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
  const goalLabel = t.behaviors[goal]?.label ?? '';
  const progress = targetLine(action, measures);

  return (
    <Card
      onPress={onExpand}
      accessibilityLabel={t.today.actionA11y(action.title, action.minutes, done)}
      accessibilityHint={t.today.tapForWhy}
      accessibilityState={{ expanded: open }}
      tone={done ? 'sunk' : 'surface'}
      style={styles.actionCard}
    >
      <View style={styles.actionLine}>
        <IconBadge icon={Icon} fg={tint.fg} bg={tint.bg} size={44} />
        <View style={styles.actionText}>
          <Text style={[styles.actionTitle, done && styles.actionTitleDone]}>{action.title}</Text>
          <View style={styles.chips}>
            <Chip icon={Clock} label={t.today.actionMinutes(action.minutes)} />
            {goalLabel ? (
              <Chip label={goalLabel} fg={tint.fg === color.smoking ? color.roseInk : color.ink2} bg={tint.bg} />
            ) : null}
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
          <Check size={22} color={done ? color.night : color.rule} strokeWidth={3} />
        </Pressable>
      </View>
      {open ? (
        <View style={styles.detail}>
          {action.why ? (
            <View style={styles.detailBlock}>
              <Label tone="brass">{t.today.why}</Label>
              <Body tone="ink2">{action.why}</Body>
            </View>
          ) : null}
          {action.technique ? (
            <View style={styles.detailBlock}>
              <Label tone="brass">{t.today.technique}</Label>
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
  headerText: { flex: 1, gap: 2 },
  greeting: {
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 46,
    color: color.ink,
    letterSpacing: -0.8,
  },
  gap: { gap: space.md },
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  bannerText: { flex: 1, gap: space['2xs'] },
  milestoneTitle: {
    fontFamily: font.displayMedium,
    fontSize: text.lg,
    lineHeight: leading.lg,
    color: color.ink,
  },
  sectionHead: { gap: space['2xs'], marginTop: space.xs },
  list: { gap: space.sm },
  actionCard: { paddingVertical: space.md },
  actionLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  actionText: { flex: 1, gap: space.xs },
  actionTitle: {
    fontFamily: font.bodyMedium,
    fontSize: text.body,
    lineHeight: leading.body - 2,
    color: color.ink,
  },
  actionTitleDone: { color: color.muted, textDecorationLine: 'line-through' },
  chips: { flexDirection: 'row', gap: space['2xs'], flexWrap: 'wrap' },
  check: {
    width: hitTarget,
    height: hitTarget,
    borderRadius: hitTarget / 2,
    borderWidth: 2,
    borderColor: color.rule,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
  },
  checkOn: { backgroundColor: color.brass, borderColor: color.brass },
  pressed: { opacity: 0.75 },
  detail: {
    marginTop: space.md,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.rule,
    gap: space.sm,
    borderRadius: radius.part,
  },
  detailBlock: { gap: 2 },
  centerNote: { textAlign: 'center' },
  reelCard: { gap: space.sm },
  goalRow: { gap: space.sm, paddingVertical: space['2xs'], paddingEnd: space.md },
  goalCard: { width: 128, gap: 2, borderWidth: 2 },
  goalCardOpen: { borderColor: 'transparent' },
  goalCardDone: { backgroundColor: color.brassSoft, borderColor: color.brass },
  goalTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: space.xs },
  goalCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: color.brass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalLabel: {
    fontFamily: font.displayMedium,
    fontSize: text.body - 1,
    lineHeight: leading.body - 4,
    color: color.ink,
  },
  goalStatus: { fontFamily: font.body, fontSize: text.xs + 1, lineHeight: leading.xs + 2, color: color.muted },
  reelTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  reelText: { flex: 1, gap: 2 },
  reelFigure: {
    fontFamily: font.display,
    fontSize: text.xl,
    lineHeight: leading.xl,
    color: color.ink,
    fontVariant: ['tabular-nums'],
  },
});
