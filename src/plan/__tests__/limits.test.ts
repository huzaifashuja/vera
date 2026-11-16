import type { DailyAggregate } from '../../../modules/accessibility-reader';
import { applyPlanLimits, limitSource, limitValue, usageForPlan, usePlanLimit, userSetsLimit, type LimitKey } from '../limits';

const base = {
  reelDailyLimit: 50,
  screenTimeDailyLimit: 90,
  brainrotLimitMin: null as number | null,
  longSessionMin: null as number | null,
  lateNightMin: null as number | null,
  inBedMin: null as number | null,
  winddownMin: null as number | null,
  lyingDayMin: null as number | null,
  limitsByUser: [] as LimitKey[],
  planLimits: null,
};
const plan = { daily_videos: 70, daily_screen_minutes: 120, brainrot_minutes: 8, long_session_minutes: 20, late_night_minutes: 10 };

describe('check-in limits', () => {
  test('a plan sets every limit the user has not set', () => {
    const patch = applyPlanLimits(base, plan)!;
    expect(patch).toMatchObject({
      reelDailyLimit: 70,
      screenTimeDailyLimit: 120,
      brainrotLimitMin: 8,
      longSessionMin: 20,
      lateNightMin: 10,
      planLimits: plan,
    });
  });

  test("the user's own limit stays when a new plan arrives", () => {
    const s = { ...base, ...userSetsLimit(base, 'daily_videos', 30) };
    expect(s.limitsByUser).toEqual(['daily_videos']);
    const patch = applyPlanLimits(s, plan)!;
    expect(patch.reelDailyLimit).toBeUndefined();
    expect(patch.screenTimeDailyLimit).toBe(120);
    expect(limitSource({ ...s, ...patch }, 'daily_videos')).toBe('user');
    expect(limitSource({ ...s, ...patch }, 'daily_screen_minutes')).toBe('plan');
  });

  test("going back to the plan's number hands the limit back to the plan", () => {
    const s = { ...base, planLimits: plan, reelDailyLimit: 30, limitsByUser: ['daily_videos'] as LimitKey[] };
    const back = usePlanLimit(s, 'daily_videos')!;
    expect(back).toEqual({ reelDailyLimit: 70, limitsByUser: [] });
  });

  test('a plan from before the in-bed limit still applies the others', () => {
    const patch = applyPlanLimits(base, plan)!;
    expect(patch.reelDailyLimit).toBe(70);
    expect(patch.inBedMin).toBeUndefined();
    const newer = applyPlanLimits(base, { ...plan, in_bed_minutes: 7 })!;
    expect(newer.inBedMin).toBe(7);
  });

  test('a plan without the lying-down limits still applies the rest, and keeps the defaults', () => {
    const patch = applyPlanLimits(base, { ...plan, in_bed_minutes: 7 })!;
    expect(patch.inBedMin).toBe(7);
    expect(patch.winddownMin).toBeUndefined();
    expect(patch.lyingDayMin).toBeUndefined();
    expect(limitValue(base, 'winddown_minutes')).toBe(15);
    expect(limitValue(base, 'lying_day_minutes')).toBe(30);
  });

  test('the lying-down limits clamp to their bounds', () => {
    const low = applyPlanLimits(base, { ...plan, winddown_minutes: 1, lying_day_minutes: 3 })!;
    expect(low.winddownMin).toBe(5);
    expect(low.lyingDayMin).toBe(15);
    const high = applyPlanLimits(base, { ...plan, winddown_minutes: 90, lying_day_minutes: 200 })!;
    expect(high.winddownMin).toBe(30);
    expect(high.lyingDayMin).toBe(60);
    const mid = applyPlanLimits(base, { ...plan, winddown_minutes: 12.4, lying_day_minutes: 45 })!;
    expect(mid.winddownMin).toBe(12);
    expect(mid.lyingDayMin).toBe(45);
  });

  test("the user's own lying-down limit stays when a plan arrives", () => {
    const s = { ...base, ...userSetsLimit(base, 'lying_day_minutes', 50) };
    const patch = applyPlanLimits(s, { ...plan, lying_day_minutes: 20 })!;
    expect(patch.lyingDayMin).toBeUndefined();
    expect(limitSource({ ...s, ...patch }, 'lying_day_minutes')).toBe('user');
  });

  test('an incomplete or out-of-range answer is clamped or ignored', () => {
    expect(applyPlanLimits(base, { daily_videos: 70 })).toBeNull();
    expect(applyPlanLimits(base, { ...plan, daily_videos: 9999 })!.reelDailyLimit).toBe(300);
  });

  test('without a plan the .env defaults are used', () => {
    expect(limitValue(base, 'brainrot_minutes')).toBe(10);
    expect(limitSource(base, 'brainrot_minutes')).toBe('default');
  });

  test('usage averages past days only, never today', () => {
    const agg = (day: string, reels: number, mins: number) => ({ day, reels, totalTargetMinutes: mins }) as DailyAggregate;
    const u = usageForPlan([agg('2026-03-08', 80, 60), agg('2026-03-09', 100, 90), agg('2026-03-10', 500, 400)], '2026-03-10', base);
    expect(u.days).toBe(2);
    expect(u.avg_videos_per_day).toBe(90);
    expect(u.avg_screen_minutes_per_day).toBe(75);
    expect(u.current_limits.daily_videos).toBe(50);
  });
});
