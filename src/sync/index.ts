import AccessibilityReader, { type DailyAggregate } from '../../modules/accessibility-reader';
import { countDoneByFinishDay, getActionsForDay, getCompletedDays, getPlanDays, replaceDayActions } from '../db/actions';
import { getDailyHealth, type DailyHealth } from '../db/health';
import { getLatestPlan, getPlanForDay, savePlan, type Plan } from '../db/plans';
import { kvGet, kvSet, loadSettings, type Behavior } from '../db/settings';
import { t } from '../i18n';
import { baselineForPlan } from '../plan/baseline';
import { usageForPlan } from '../plan/limits';
import { planToNewActions, starterPlan } from '../plan/starterPlan';
import { addDays, dayKey } from '../streak/dayKey';
import { computeStreak } from '../streak/streakEngine';
import { config } from '../config';
import { devLog } from '../utils/devLog';
import { ensureSession, getSupabase } from './client';
import { nextRetry, readRetry, shouldAsk } from './planRetry';

const PLAN_RETRY_KEY = 'plan_retry';

/**
 * Cloud sync and plan fetching. Only daily totals leave the phone: minutes per category,
 * screen time per app, steps, sleep, active minutes, resting heart rate, actions done and
 * streak. Captions, on-screen text and images are never sent. The plan request also carries the
 * user's setup answers for their current goals, and how the last plan went (the planner's own task
 * titles, done or not, and the measured numbers); these reach Gemini but are not stored in the cloud.
 */

export type PlanSource = 'plan' | 'cached' | 'starter';

export type SyncResult = {
  source: PlanSource;
  note: string;
  /** True when the cloud answered this run. */
  online: boolean;
  /** The brainrot box limit the plan set, in minutes per session. */
  brainrotLimitMin?: number;
  /** Every check-in limit the plan set (src/plan/limits.ts). */
  limits?: Record<string, number>;
};

type PlanResponse = { plan: Plan; model?: string; cached?: boolean };

function localHhMm(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Rejects after config.requestTimeoutMs so a stalled connection never blocks the cycle. */
function withTimeout<T>(p: PromiseLike<T>, ms = config.requestTimeoutMs): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    Promise.resolve(p).then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

function withoutDistress<T extends Record<string, number | undefined>>(m: T | undefined): Partial<T> {
  const { distress: _drop, ...rest } = (m ?? {}) as Record<string, number | undefined>;
  return rest as Partial<T>;
}

async function nativeAggregates(from: string, to: string): Promise<DailyAggregate[]> {
  try {
    return await AccessibilityReader.getDailyAggregates(from, to);
  } catch {
    return [];
  }
}

async function buildAggregateRows(userId: string, days: string[], health: DailyHealth[]) {
  const completed = await getCompletedDays();
  const aggs = await nativeAggregates(days[0], days[days.length - 1]);
  const rows = [];
  for (const day of days) {
    const agg = aggs.find((a) => a.day === day);
    const h = health.find((r) => r.day === day);
    rows.push({
      user_id: userId,
      day,
      category_minutes: agg?.categoryMinutes ?? {},
      // Heavy-topic (distress) minutes and check-ins stay on the phone; they are too sensitive to upload.
      // rot: brainrot or AI-made minutes, each video once (the brainrot level).
      tone_minutes: { ...withoutDistress(agg?.toneMinutes), ...(agg?.flags?.rot ? { rot: agg.flags.rot.minutes } : {}) },
      nudges: withoutDistress(agg?.nudges),
      screen_time: agg?.screenTime ?? {},
      steps: h?.steps ?? null,
      sleep_min: h?.sleep_min ?? null,
      // Local "HH:MM": the plan function averages bedtimes as times of day.
      sleep_start: h?.sleep_start != null ? localHhMm(h.sleep_start) : null,
      sleep_end: h?.sleep_end != null ? localHhMm(h.sleep_end) : null,
      active_min: h?.active_min ?? null,
      resting_hr: h?.resting_hr ?? null,
      actions_done: await countDoneByFinishDay(day),
      streak: computeStreak(completed, day).state.current,
    });
  }
  return rows;
}

/**
 * How the last plan went, for the planner: the most recent earlier plan day in full, and up to 7
 * days of planned and done counts. Run after autoCompleteActions, so targets are already settled.
 */
async function planHistory(today: string) {
  const days = await getPlanDays(today, 7);
  const history = days.map((d) => ({ day: d.day, planned: d.planned, done: d.done }));
  const prevDay = days[0]?.day;
  if (!prevDay) return { previousDay: null, history };
  const actions = (await getActionsForDay(prevDay)).map((a) => ({
    title: a.title,
    behavior: String(a.behavior),
    done: a.done_at != null,
    auto: a.auto_done === 1,
    target: a.metric && a.target != null ? { metric: a.metric, value: a.target } : null,
    measured: a.measured,
  }));
  return { previousDay: { day: prevDay, actions }, history };
}

/** Writes today's starter actions if the day has none. Safe to call often. */
export async function ensureTodayActions(now = new Date()): Promise<void> {
  const day = dayKey(now);
  const existing = await getActionsForDay(day);
  if (existing.length > 0) return;
  const settings = await loadSettings();
  const cached = await getPlanForDay(day);
  if (cached) {
    await replaceDayActions(day, 'plan', planToNewActions(day, cached.plan));
    return;
  }
  const latest = await getLatestPlan();
  if (latest && latest.plan.actions.length > 0) {
    await replaceDayActions(day, 'cached', planToNewActions(day, latest.plan));
    return;
  }
  const starter = starterPlan(day, settings.goals as Behavior[]);
  await replaceDayActions(day, 'starter', planToNewActions(day, starter));
}

/**
 * Upserts the last two days of totals, then asks the generate-plan function for today's plan.
 * Any failure falls back to the cached plan or the starter plan. Never throws.
 */
export async function syncAndPlan(now = new Date(), { force = false }: { force?: boolean } = {}): Promise<SyncResult> {
  const day = dayKey(now);
  const fallback = async (): Promise<SyncResult> => {
    await ensureTodayActions(now);
    const rows = await getActionsForDay(day);
    const source = (rows[0]?.source as PlanSource | undefined) ?? 'starter';
    const cached = await getPlanForDay(day);
    return { source, note: cached?.plan.note || (source === 'starter' ? t.starter.note : ''), online: false };
  };

  // Each way to the starter plan says why in the log (adb logcat -s ReactNativeJS), never on screen.
  // Expected reasons (offline build, signed out) only in development; failures in every build.
  const offline = async (why: string, failure = true): Promise<SyncResult> => {
    if (failure) console.warn(`[sync] using the starter plan: ${why}`);
    else devLog(`[sync] using the starter plan: ${why}`);
    try {
      return await fallback();
    } catch (e) {
      // Even the local database failed: today's screen still shows the starter note.
      console.warn(`[sync] local fallback failed: ${String(e)}`);
      return { source: 'starter', note: t.starter.note, online: false };
    }
  };

  try {
    const supabase = getSupabase();
    if (!supabase) return await offline('no Supabase URL or key in this build', false);
    const settings = await loadSettings();
    const userId = await withTimeout(ensureSession());
    if (!userId) return await offline('nobody is signed in', false);

    const days = [addDays(day, -1), day];
    const health = await getDailyHealth(days[0], days[1]);
    const rows = await buildAggregateRows(userId, days, health);
    const { error: upsertError } = await withTimeout(supabase.from('daily_aggregates').upsert(rows));
    if (upsertError) return await offline(`daily totals upload failed: ${upsertError.message}`);

    const todayRows = await getActionsForDay(day);
    if (todayRows.length > 0 && todayRows.every((r) => r.source === 'plan')) {
      const cached = await getPlanForDay(day);
      return { source: 'plan', note: cached?.plan.note ?? '', online: true, brainrotLimitMin: cached?.plan.brainrotLimitMin, limits: cached?.plan.limits };
    }

    // After Gemini could not write today's plan, wait a while before asking again (planRetry.ts);
    // pull to refresh asks at once.
    const retry = readRetry(await kvGet(PLAN_RETRY_KEY));
    if (!shouldAsk(retry, day, now.getTime(), force)) {
      return await offline('waiting before asking Gemini again', false);
    }

    const { previousDay, history } = await planHistory(day);
    // Recent videos and minutes per day, for the planner's check-in limits (numbers only, not stored).
    const recent = await AccessibilityReader.getDailyAggregates(addDays(day, -7), day).catch(() => [] as DailyAggregate[]);
    const usage = usageForPlan(recent, day, settings);

    const { data, error } = await withTimeout(
      supabase.functions.invoke<PlanResponse>('generate-plan', {
        body: {
          day,
          goals: settings.goals,
          baseline: baselineForPlan(settings.baseline, settings.goals),
          previousDay,
          history,
          usage,
          language: settings.language,
          localTime: localHhMm(now.getTime()),
          weekday: now.toLocaleDateString('en', { weekday: 'long' }),
        },
      }),
      // Gemini can take a while and the function tries backup models (40 s budget there), so allow 45 s.
      45_000
    );
    // The server's own fallback is not better than ours, and caching it would block a real plan later today.
    if (error || !data?.plan?.actions?.length || data.model === 'fallback') {
      // Gemini was busy or failed: keep today's starter (or last) plan and ask again later.
      await kvSet(PLAN_RETRY_KEY, JSON.stringify(nextRetry(day, now.getTime()))).catch(() => {});
      return await offline(
        (error ? `plan request failed: ${String(error.message ?? error)}` : `no usable plan (model ${data?.model ?? 'none'})`) +
          '; asking again in 30 minutes or on pull to refresh',
      );
    }
    devLog(`[sync] plan from ${data.model}${data.cached ? ' (cached)' : ''}`);

    await savePlan(day, data.plan, data.model ?? null);
    await replaceDayActions(day, 'plan', planToNewActions(day, data.plan));
    return { source: 'plan', note: data.plan.note ?? '', online: true, brainrotLimitMin: data.plan.brainrotLimitMin, limits: data.plan.limits };
  } catch (e) {
    return await offline(`error: ${String(e)}`);
  }
}
