import type { MascotMood, StreakNotification } from '../../modules/accessibility-reader/src/AccessibilityReader.types';
import { config } from '../config';
import type { NotificationTypes, Settings } from '../db/settings';
import { t } from '../i18n';
import { addDays, atMinutesMs, dayKey, minutesOfDay, type DayKey } from './dayKey';
import { computeStreak } from './streakEngine';

export const DEFAULT_REMINDER_MIN = config.reminderDefaultMin;
export const AT_RISK_MIN = config.atRiskMin;
export const MORNING_MIN = 9 * 60;
export const REENGAGE_MIN = 11 * 60;
export const HORIZON_DAYS = 6;
/** After the first action of the day, the nudge toward the next one comes this much later. */
export const MOMENTUM_DELAY_MIN = 120;

type TypeKey = keyof NotificationTypes;
const PRIORITY: Record<TypeKey, number> = { atRisk: 0, recovery: 1, reminder: 2, reengage: 3 };

export type NotifyPrefs = Pick<Settings, 'quietStartMin' | 'quietEndMin' | 'maxPerDay' | 'types' | 'reminderMinutes'>;

export type NextAction = { title: string; minutes: number; behavior: string } | null;

export type BuildInput = {
  now: Date;
  completedDays: DayKey[];
  /** Times of day (minutes after midnight) of recent finished actions, newest first. */
  recentDoneMinutes: number[];
  nextAction: NextAction;
  prefs: NotifyPrefs;
  /** Today's plan: actions done and planned. The streak counts a day with one action; these nudges cover the rest. */
  todayProgress?: { done: number; total: number };
};

type Candidate = StreakNotification & { type: TypeKey; minutes: number; day: DayKey };

export function medianMinutes(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function usualReminderMinutes(prefs: Pick<NotifyPrefs, 'reminderMinutes'>, recent: number[]): number {
  if (prefs.reminderMinutes != null) return prefs.reminderMinutes;
  const m = medianMinutes(recent.slice(0, 7));
  return m ?? DEFAULT_REMINDER_MIN;
}

export function inQuietHours(minutes: number, startMin: number, endMin: number): boolean {
  if (startMin === endMin) return false;
  return startMin < endMin ? minutes >= startMin && minutes < endMin : minutes >= startMin || minutes < endMin;
}

/**
 * Pure: the notifications to schedule over the next days. Each future day is projected with
 * the streak engine as if nothing more gets done, so "at risk" and "repair" only appear when true.
 */
export function buildNotifications(input: BuildInput): StreakNotification[] {
  const { now, completedDays, recentDoneMinutes, nextAction, prefs } = input;
  const today = dayKey(now);
  const reminderMin = usualReminderMinutes(prefs, recentDoneMinutes);
  const out: Candidate[] = [];
  const everDone = completedDays.length > 0;
  const actionTitle = nextAction?.title ?? null;
  const sleepy = nextAction?.behavior === 'sleep';

  const push = (c: Omit<Candidate, 'atMs'> & { day: DayKey }) => {
    if (!prefs.types[c.type]) return;
    if (inQuietHours(c.minutes, prefs.quietStartMin, prefs.quietEndMin)) return;
    const atMs = atMinutesMs(c.day, c.minutes);
    if (atMs <= now.getTime()) return;
    out.push({ ...c, atMs });
  };

  for (let i = 0; i < HORIZON_DAYS; i += 1) {
    const day = addDays(today, i);
    const { state, outcomes } = computeStreak(completedDays, day);
    if (state.todayDone) {
      // Duolingo style: the day already counts, but the plan is not finished. One nudge toward the
      // next action a little later, and an evening note while today's actions are still open.
      const p = input.todayProgress;
      if (i === 0 && p && p.total > 1 && p.done > 0 && p.done < p.total) {
        const nowMin = minutesOfDay(now.getTime());
        const momentumAt = Math.max(nowMin + MOMENTUM_DELAY_MIN, reminderMin);
        if (p.done === 1 && momentumAt < AT_RISK_MIN) {
          push({
            id: `momentum-${day}`, type: 'reminder', day, minutes: momentumAt,
            title: t.notifications.momentumTitle(p.done, p.total),
            body: t.notifications.momentumBody(actionTitle, nextAction?.minutes ?? null),
            mascotMood: 'celebrate',
          });
        }
        push({
          id: `goal-${day}`, type: 'atRisk', day, minutes: AT_RISK_MIN,
          title: t.notifications.goalRiskTitle(p.done, p.total),
          body: t.notifications.goalRiskBody(actionTitle),
          mascotMood: 'happy',
        });
      }
      continue;
    }
    const todayAction = i === 0 ? actionTitle : null;
    const n = state.current;
    const lapse = state.lapseDays;
    const yesterdayFreeze = !!outcomes[addDays(day, -1)]?.usedFreeze;
    const mood: MascotMood = i === 0 && sleepy ? 'sleepy' : 'calm';

    if (!everDone) {
      // New user: invite on the first two days only.
      if (i <= 1) {
        push({
          id: `reminder-${day}`, type: 'reminder', day, minutes: reminderMin,
          title: t.notifications.appTitle,
          body: todayAction ? t.notifications.reminderBody(todayAction) : t.notifications.reminderGeneric,
          mascotMood: mood,
        });
      }
      continue;
    }

    if (lapse === 1 && state.status === 'active') {
      const nearMilestone = [3, 7, 14, 30, 50].includes(n + 1);
      push({
        id: `reminder-${day}`, type: 'reminder', day, minutes: reminderMin,
        title: t.common.days(n),
        body: nearMilestone ? t.notifications.milestoneAhead(n + 1, todayAction) : sleepy && todayAction ? t.notifications.sleepBody(todayAction) : todayAction ? t.notifications.reminderBody(todayAction) : t.notifications.reminderGeneric,
        mascotMood: nearMilestone ? 'proud' : mood,
      });
      if (n > 0) {
        push({
          id: `atrisk-${day}`, type: 'atRisk', day, minutes: AT_RISK_MIN,
          title: t.common.days(n),
          body: t.notifications.atRiskBody(todayAction),
          mascotMood: 'happy',
        });
      }
      continue;
    }

    if (lapse === 2) {
      if (yesterdayFreeze && state.status === 'active') {
        push({
          id: `freeze-${day}`, type: 'recovery', day, minutes: MORNING_MIN,
          title: t.notifications.freezeUsedTitle(n), body: t.notifications.freezeUsedBody, mascotMood: 'calm',
        });
        push({
          id: `atrisk-${day}`, type: 'atRisk', day, minutes: AT_RISK_MIN,
          title: t.common.days(n), body: t.notifications.atRiskBody(todayAction), mascotMood: 'happy',
        });
      } else if (state.status === 'paused') {
        push({
          id: `repair-${day}`, type: 'recovery', day, minutes: MORNING_MIN,
          title: t.notifications.repairTitle(state.pausedStreak), body: t.notifications.repairBody(state.pausedStreak), mascotMood: 'calm',
        });
        push({
          id: `reminder-${day}`, type: 'reminder', day, minutes: reminderMin,
          title: t.notifications.repairTitle(state.pausedStreak),
          body: todayAction ? t.notifications.reminderBody(todayAction) : t.notifications.reminderGeneric,
          mascotMood: mood,
        });
      } else {
        push({
          id: `reengage-${day}`, type: 'reengage', day, minutes: REENGAGE_MIN,
          title: t.notifications.reengageTitle, body: t.notifications.reengageDay2, mascotMood: 'calm',
        });
      }
      continue;
    }

    if (lapse === 3 && state.status === 'paused') {
      push({
        id: `repairlast-${day}`, type: 'recovery', day, minutes: AT_RISK_MIN,
        title: t.notifications.repairLastTitle(state.pausedStreak),
        body: t.notifications.repairLastBody(state.pausedStreak),
        mascotMood: 'calm',
      });
      continue;
    }

    if (lapse === 5) {
      push({
        id: `reengage-${day}`, type: 'reengage', day, minutes: REENGAGE_MIN,
        title: t.notifications.reengageTitle, body: t.notifications.reengageDay5, mascotMood: 'calm',
      });
    }
    // Any other lapse day: stay quiet.
  }

  // At most maxPerDay per day, keeping the most useful, then sorted in time.
  const byDay = new Map<DayKey, Candidate[]>();
  for (const c of out) byDay.set(c.day, [...(byDay.get(c.day) ?? []), c]);
  const kept: Candidate[] = [];
  for (const list of byDay.values()) {
    list.sort((a, b) => PRIORITY[a.type] - PRIORITY[b.type]);
    kept.push(...list.slice(0, Math.max(0, prefs.maxPerDay)));
  }
  kept.sort((a, b) => a.atMs - b.atMs);
  return kept.map(({ id, atMs, title, body, mascotMood }) => ({ id, atMs, title, body, mascotMood }));
}

