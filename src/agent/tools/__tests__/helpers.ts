import type { ActionRow } from '../../../db/actions';
import type { Settings } from '../../../db/settings';
import type { ToolContext } from '../../types';

export const NOW = new Date(2026, 10, 25, 14, 30, 0);
export const TODAY = '2026-11-25';

export function makeSettings(over: Partial<Settings> = {}): Settings {
  return {
    goals: ['movement', 'screen_time'],
    baseline: null,
    onboardingDone: true,
    reminderMinutes: null,
    quietStartMin: 22 * 60,
    quietEndMin: 8 * 60,
    maxPerDay: 3,
    types: { reminder: true, atRisk: true, recovery: true, reengage: true },
    modelWifiOnly: true,
    sources: { capture: true, usage: true, health: true },
    health: { steps: false, sleep: false, exercise: false, restingHr: false },
    language: 'en',
    nudgesEnabled: true,
    nudgesOff: [],
    reelDailyLimit: 100,
    screenTimeDailyLimit: 120,
    brainrotLimitMin: 10,
    longSessionMin: null,
    lateNightMin: null,
    inBedMin: null,
    winddownMin: null,
    lyingDayMin: null,
    limitsByUser: [],
    planLimits: null,
    faithVerse: false,
    guideSeen: true,
    ...over,
  };
}

export function makeCtx(over: Partial<ToolContext> = {}, settings: Partial<Settings> = {}): ToolContext & {
  onDataChanged: jest.Mock;
  updateSetting: jest.Mock;
  navigate: jest.Mock;
} {
  return {
    now: NOW,
    settings: makeSettings(settings),
    onDataChanged: jest.fn(),
    updateSetting: jest.fn(async () => {}),
    navigate: jest.fn(() => true),
    ...over,
  } as never;
}

export function row(over: Partial<ActionRow> = {}): ActionRow {
  return {
    id: 'a1',
    day: TODAY,
    title: 'Walk 10 minutes',
    behavior: 'movement',
    why: 'Plan reason',
    minutes: 10,
    technique: 'Implementation intention',
    source: 'plan',
    done_at: null,
    metric: 'steps',
    target: 3000,
    measured: 1200,
    auto_done: 0,
    settled: 0,
    user_set: 0,
    ...over,
  };
}

export const streakResult = (over: Record<string, unknown> = {}) => ({
  state: {
    current: 4,
    longest: 9,
    totalActiveDays: 12,
    freezes: 1,
    run: 4,
    status: 'active',
    todayDone: false,
    lastCompletedDay: '2026-11-24',
    pausedStreak: 0,
    pausedDay: null,
    repairUntilDay: null,
    lapseDays: 1,
    milestoneToday: null,
    ...over,
  },
  outcomes: {},
});
