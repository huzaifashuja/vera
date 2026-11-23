import { LIMITS, clampLimit, readLimits, sanitizeUsage } from '../limits';

describe('check-in limits from the plan', () => {
  test('clamps to the allowed range and rounds', () => {
    expect(clampLimit('daily_videos', 5)).toBe(LIMITS.daily_videos.min);
    expect(clampLimit('daily_videos', 999)).toBe(LIMITS.daily_videos.max);
    expect(clampLimit('brainrot_minutes', 7.6)).toBe(8);
    expect(clampLimit('late_night_minutes', 'ten')).toBeNull();
  });

  test('usage keeps only known numbers and limit names', () => {
    const u = sanitizeUsage({
      days: 7,
      avg_videos_per_day: 88.4,
      avg_screen_minutes_per_day: -3,
      current_limits: { daily_videos: 60, brainrot_minutes: 99, unknown: 3 },
      set_by_user: ['daily_videos', 'hack', 'daily_videos'],
      caption: 'free text never reaches the prompt',
    });
    expect(u).toEqual({
      days: 7,
      avg_videos_per_day: 88,
      avg_screen_minutes_per_day: null,
      avg_in_bed_minutes_per_day: null,
      current_limits: { daily_videos: 60, brainrot_minutes: 20 },
      set_by_user: ['daily_videos'],
    });
    expect(sanitizeUsage('nope')).toBeNull();
  });

  test("the model sets limits, but a user's own limit is kept", () => {
    const usage = sanitizeUsage({ current_limits: { daily_videos: 60, daily_screen_minutes: 120 }, set_by_user: ['daily_screen_minutes'] });
    const limits = readLimits(
      { daily_video_limit: 75, daily_screen_minutes_limit: 45, brainrot_limit_minutes: 8, long_session_minutes: 20 },
      usage,
    );
    expect(limits.daily_videos).toBe(75); // from the plan
    expect(limits.daily_screen_minutes).toBe(120); // the user's own, unchanged
    expect(limits.brainrot_minutes).toBe(8);
    expect(limits.long_session_minutes).toBe(20);
    expect(limits.late_night_minutes).toBe(LIMITS.late_night_minutes.fallback); // missing: default
  });

  test("the in-bed limit defaults to 10, the paper's per-10-minutes figure, within 5 to 20", () => {
    expect(readLimits({}, null).in_bed_minutes).toBe(10);
    expect(readLimits({ in_bed_minutes: 2 }, null).in_bed_minutes).toBe(5);
    expect(readLimits({ in_bed_minutes: 7 }, null).in_bed_minutes).toBe(7);
  });

  test('the lying-down limits default to 15 and 30 and clamp to 5 to 30 and 15 to 60', () => {
    const none = readLimits({}, null);
    expect(none.winddown_minutes).toBe(15);
    expect(none.lying_day_minutes).toBe(30);
    const low = readLimits({ winddown_minutes: 1, lying_day_minutes: 2 }, null);
    expect(low.winddown_minutes).toBe(5);
    expect(low.lying_day_minutes).toBe(15);
    const high = readLimits({ winddown_minutes: 99, lying_day_minutes: 999 }, null);
    expect(high.winddown_minutes).toBe(30);
    expect(high.lying_day_minutes).toBe(60);
    const usage = sanitizeUsage({ current_limits: { lying_day_minutes: 50 }, set_by_user: ['lying_day_minutes'] });
    expect(readLimits({ lying_day_minutes: 20 }, usage).lying_day_minutes).toBe(50);
  });

  test('a missing answer falls back to the current limit before the default', () => {
    const usage = sanitizeUsage({ current_limits: { daily_videos: 40 } });
    expect(readLimits({}, usage).daily_videos).toBe(40);
    expect(readLimits({}, null).daily_videos).toBe(LIMITS.daily_videos.fallback);
  });
});
