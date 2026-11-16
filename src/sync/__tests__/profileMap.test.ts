import type { Settings } from '../../db/settings';
import { PROFILE_KEYS, profileFromSettings, settingsFromProfile } from '../profileMap';

const settings: Settings = {
  goals: ['movement', 'sleep'],
  baseline: { capturedAt: '2026-11-15', sleepHours: '6-7', stage: 'preparation' },
  onboardingDone: true,
  reminderMinutes: 19 * 60,
  quietStartMin: 22 * 60,
  quietEndMin: 8 * 60,
  maxPerDay: 2,
  types: { reminder: true, atRisk: true, recovery: false, reengage: true },
  modelWifiOnly: false,
  sources: { capture: true, usage: false, health: true },
  health: { steps: true, sleep: false, exercise: false, restingHr: false },
  language: 'en',
  nudgesEnabled: true,
  nudgesOff: ['late_night'],
  reelDailyLimit: 40,
  screenTimeDailyLimit: 90,
  brainrotLimitMin: 8,
  longSessionMin: null,
  lateNightMin: null,
  inBedMin: 7,
  winddownMin: 12,
  lyingDayMin: null,
  limitsByUser: ['in_bed_minutes'],
  planLimits: { daily_videos: 40 },
  faithVerse: true,
  guideSeen: true,
};

describe('profileFromSettings', () => {
  it('keeps goals, answers and portable settings', () => {
    const row = profileFromSettings(settings);
    expect(row.goals).toEqual(['movement', 'sleep']);
    expect(row.baseline?.stage).toBe('preparation');
    expect(row.onboarding_done).toBe(true);
    expect(row.settings).toMatchObject({ reminderMinutes: 1140, reelDailyLimit: 40, nudgesOff: ['late_night'] });
  });

  it('never includes phone-only settings', () => {
    const row = profileFromSettings(settings);
    // Check-in limits do travel: a limit the user set by hand must survive a new phone.
    for (const key of ['sources', 'health', 'modelWifiOnly']) {
      expect(row.settings).not.toHaveProperty(key);
      expect(row).not.toHaveProperty(key);
    }
  });

  it('includes the daily verse preference only once the question was answered', () => {
    // Unanswered (the default "off" during setup): left out, so a new phone still asks.
    const before = profileFromSettings(settings);
    expect(before.settings).not.toHaveProperty('faithVerse');
    // Answered: it travels, so another phone knows whether to show verses.
    const after = profileFromSettings(settings, { faithAnswered: true });
    expect(after.settings).toHaveProperty('faithVerse', true);
    expect(PROFILE_KEYS).toContain('faithVerse');
    expect(settingsFromProfile(after).settings.faithVerse).toBe(true);
    expect(settingsFromProfile(profileFromSettings({ ...settings, faithVerse: false }, { faithAnswered: true })).settings.faithVerse).toBe(false);
    // Which verses were shown never leaves the phone.
    expect(JSON.stringify(after)).not.toMatch(/history/i);
    // A malformed value is ignored on the way in.
    expect(settingsFromProfile({ ...after, settings: { ...after.settings, faithVerse: 'yes' } }).settings).not.toHaveProperty('faithVerse');
  });

  it('never includes guideSeen, so a new phone shows the tab guide again', () => {
    const row = profileFromSettings(settings);
    expect(row.settings).not.toHaveProperty('guideSeen');
    expect(row).not.toHaveProperty('guideSeen');
    expect(JSON.stringify(row)).not.toMatch(/guide/i);
    expect(PROFILE_KEYS).not.toContain('guideSeen');
    const back = settingsFromProfile({ ...row, settings: { ...row.settings, guideSeen: true } as typeof row.settings });
    expect(back.settings).not.toHaveProperty('guideSeen');
  });

  it('round-trips through settingsFromProfile', () => {
    const back = settingsFromProfile(profileFromSettings(settings));
    expect(back.onboardingDone).toBe(true);
    expect(back.settings).toMatchObject({
      goals: ['movement', 'sleep'],
      language: 'en',
      reminderMinutes: 1140,
      types: settings.types,
      screenTimeDailyLimit: 90,
    });
    expect(back.settings.baseline?.capturedAt).toBe('2026-11-15');
  });

  it('carries the lying-down limits to a new phone', () => {
    const row = profileFromSettings(settings);
    expect(row.settings).toMatchObject({ winddownMin: 12, lyingDayMin: null });
    const back = settingsFromProfile(row);
    expect(back.settings.winddownMin).toBe(12);
    expect(back.settings.lyingDayMin).toBeNull();
    expect(PROFILE_KEYS).toEqual(expect.arrayContaining(['winddownMin', 'lyingDayMin']));
    expect(settingsFromProfile({ settings: { winddownMin: -3, lyingDayMin: 'long' } }).settings).toEqual({});
  });
});

describe('settingsFromProfile', () => {
  it('skips malformed values instead of trusting them', () => {
    const back = settingsFromProfile({
      goals: ['movement', 'hacking'],
      baseline: { nope: true },
      settings: { reminderMinutes: 99999, maxPerDay: 'lots', types: { reminder: 'yes' }, reelDailyLimit: 30 },
      onboarding_done: 'true',
    });
    expect(back.settings.goals).toEqual(['movement']);
    expect(back.settings).not.toHaveProperty('baseline');
    expect(back.settings).not.toHaveProperty('reminderMinutes');
    expect(back.settings).not.toHaveProperty('maxPerDay');
    expect(back.settings).not.toHaveProperty('types');
    expect(back.settings.reelDailyLimit).toBe(30);
    expect(back.onboardingDone).toBe(false);
  });

  it('handles an empty or missing row', () => {
    expect(settingsFromProfile(null)).toEqual({ settings: {}, onboardingDone: false });
    expect(settingsFromProfile({ goals: [] }).settings).not.toHaveProperty('goals');
  });

  it('a null reminder (follow the usual time) is kept', () => {
    expect(settingsFromProfile({ settings: { reminderMinutes: null } }).settings.reminderMinutes).toBeNull();
  });
});

describe('PROFILE_KEYS', () => {
  it('covers what should trigger a save', () => {
    expect(PROFILE_KEYS).toEqual(expect.arrayContaining(['goals', 'baseline', 'onboardingDone', 'reelDailyLimit']));
    expect(PROFILE_KEYS).not.toContain('sources');
  });
});
