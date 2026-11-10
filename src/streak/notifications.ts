import AccessibilityReader, { type StreakNotification } from '../../modules/accessibility-reader';
import { getActionsForDay, getCompletedDays, getRecentDoneMinutes } from '../db/actions';
import { loadSettings } from '../db/settings';
import { dayKey } from './dayKey';
import { buildNotifications } from './notificationPlan';

export * from './notificationPlan';

/** Cancels, rebuilds and schedules. Call on app open, action completion and settings change. */
export async function rescheduleNotifications(now = new Date()): Promise<StreakNotification[]> {
  try {
    const [settings, completedDays, recent, todayActions] = await Promise.all([
      loadSettings(),
      getCompletedDays(),
      getRecentDoneMinutes(7),
      getActionsForDay(dayKey(now)),
    ]);
    await AccessibilityReader.cancelStreakNotifications();
    if (!settings.onboardingDone) return [];
    const next = todayActions.find((a) => a.done_at == null) ?? null;
    const items = buildNotifications({
      now,
      completedDays,
      recentDoneMinutes: recent,
      nextAction: next ? { title: next.title, minutes: next.minutes, behavior: String(next.behavior) } : null,
      prefs: settings,
      todayProgress: { done: todayActions.filter((a) => a.done_at != null).length, total: todayActions.length },
    });
    if (items.length > 0) await AccessibilityReader.scheduleStreakNotifications(items);
    return items;
  } catch {
    return [];
  }
}
