jest.mock('../../../../modules/accessibility-reader', () => ({ __esModule: true, default: {} }));
jest.mock('../../../db/settings', () => ({ kvGet: jest.fn(), kvSet: jest.fn() }));

import { readFileSync } from 'fs';
import { join } from 'path';

import { MIN_PASSWORD } from '../../../auth/validate';
import { BREAKS, BREAK_IDS } from '../../../breaks/catalog';
import { config } from '../../../config';
import { BRAINROT_LIMIT_MAX, BRAINROT_LIMIT_MIN } from '../../../plan/brainrot';
import { IN_BED_DEFAULT_MIN, LIMIT_BOUNDS, LYING_DAY_DEFAULT_MIN, WINDDOWN_DEFAULT_MIN } from '../../../plan/limits';
import { FREEZE_EVERY, MAX_FREEZES, MILESTONES, REPAIR_WINDOW_DAYS } from '../../../streak/streakEngine';
import { checkReply, collectNumbers, numbersIn } from '../../engine/guardrails';
import { hhmm } from '../../tools/args';
import { explainVera, findGuide, NOT_IN_GUIDE } from '../../tools/explain';
import { SNOOZE_MINUTES } from '../../tools/snooze';
import { AGENT_LIMITS } from '../../types';
import { APP_GUIDE, APP_TOPICS, NATIVE } from '../app';

const KOTLIN = join(__dirname, '..', '..', '..', '..', 'modules', 'accessibility-reader', 'android', 'src', 'main', 'java', 'expo', 'modules', 'accessibilityreader');
const kt = (file: string) => readFileSync(join(KOTLIN, file), 'utf8');

describe('Vera guide: content', () => {
  it('has one entry per topic, 2 to 4 sentences each, a place in the app, no dashes or emoji', () => {
    expect(APP_GUIDE.map((e) => e.id)).toEqual([...APP_TOPICS]);
    for (const e of APP_GUIDE) {
      const sentences = e.answer.match(/[^.!?]+[.!?]+/g) ?? [];
      expect([e.id, sentences.length >= 2 && sentences.length <= 4]).toEqual([e.id, true]);
      expect(e.where.length).toBeGreaterThan(3);
      expect(e.answer).not.toMatch(/[—–]/);
      expect(e.answer).not.toMatch(/\p{Extended_Pictographic}/u);
      // Only ever to say what breaks are not.
      expect(e.answer.replace(/not brain training/gi, '')).not.toMatch(/brain training/i);
    }
  });

  /** Every number the guide says comes from code or .env, not from text typed into app.ts. */
  it('only uses numbers read from code constants and config', () => {
    const fromCode = [
      config.watchMinSeconds,
      config.modelFrames,
      config.sortEveryVideos,
      config.sortMaxPerDay,
      config.sortNoticeMin,
      config.reelDailyLimit,
      config.screenTimeDailyLimit,
      config.reelWarnPercent,
      config.nudgeMaxPerDay,
      config.nudgeCooldownMin,
      config.maxRemindersPerDay,
      ...Object.values(config.nudgeThresholds),
      BRAINROT_LIMIT_MIN,
      BRAINROT_LIMIT_MAX,
      IN_BED_DEFAULT_MIN,
      WINDDOWN_DEFAULT_MIN,
      LYING_DAY_DEFAULT_MIN,
      ...Object.values(LIMIT_BOUNDS).flatMap((b) => [b.min, b.max]),
      FREEZE_EVERY,
      MAX_FREEZES,
      REPAIR_WINDOW_DAYS * 24,
      ...MILESTONES,
      MIN_PASSWORD,
      AGENT_LIMITS.MAX_MEMORY,
      ...SNOOZE_MINUTES.map((m) => (m % 60 === 0 ? m / 60 : m)),
      ...BREAK_IDS.map((id) => BREAKS[id].minutes),
      NATIVE.frameMaxAgeHours,
      NATIVE.sessionGapMin,
      BREAK_IDS.length,
    ];
    for (const e of APP_GUIDE) {
      for (const num of numbersIn(e.answer)) expect([e.id, num, fromCode.includes(num)]).toEqual([e.id, num, true]);
    }
  });

  it('states the real defaults', () => {
    const by = Object.fromEntries(APP_GUIDE.map((e) => [e.id, e.answer]));
    expect(by.checkin_brainrot).toContain(`${config.nudgeThresholds.brainrot} minutes`);
    expect(by.checkin_lying).toContain(`${IN_BED_DEFAULT_MIN} minutes`);
    expect(by.limits).toContain(`${config.reelDailyLimit} videos`);
    expect(by.limits).toContain(`${config.screenTimeDailyLimit} minutes`);
    expect(by.streaks).toContain(`Every ${FREEZE_EVERY} days`);
    expect(by.streaks).toContain(`${REPAIR_WINDOW_DAYS * 24} hours`);
    if (config.sortEveryVideos > 0) expect(by.sorting).toContain(`${config.sortEveryVideos} videos are waiting`);
    for (const id of BREAK_IDS) expect(by.breaks).toContain(`${BREAKS[id].minutes} min`);
    // The recitation was removed from Vera: the verse is text only.
    expect(by.verse).not.toMatch(/recit|audio|listen|hear/i);
    expect(by.reminders).toContain(hhmm(config.reminderDefaultMin));
    expect(by.reminders).toContain(`${hhmm(config.quietStartMin)} to ${hhmm(config.quietEndMin)}`);
  });

  it('matches the numbers that live in the Kotlin module', () => {
    expect(kt('FrameStash.kt')).toContain(`MAX_AGE_MS = ${NATIVE.frameMaxAgeHours} * 60 * 60_000L`);
    expect(kt('WellbeingWatch.kt')).toContain(`SESSION_GAP_MS = ${NATIVE.sessionGapMin} * 60_000L`);
    expect(kt('WellbeingWatch.kt')).toContain(`h >= ${Number(NATIVE.lateNightFrom.slice(0, 2))} ||`);
    const posture = kt('PostureSensor.kt');
    expect(posture).toContain(`BED_FROM_HOUR = ${Number(NATIVE.nightStart.slice(0, 2))}`);
    expect(posture).toContain(`BED_UNTIL_HOUR = ${Number(NATIVE.nightEnd.slice(0, 2))}`);
    // The lying-down defaults in Kotlin match the ones in src/plan/limits.ts.
    expect(kt('LyingWindows.kt')).toContain(
      `DEFAULT_MIN = mapOf(NIGHT to ${IN_BED_DEFAULT_MIN}.0, WINDDOWN to ${WINDDOWN_DEFAULT_MIN}.0, DAY to ${LYING_DAY_DEFAULT_MIN}.0)`,
    );
  });

  it('passes the reply guardrails when Lumi repeats an answer', () => {
    for (const e of APP_GUIDE) {
      const g = checkReply(e.answer, collectNumbers({ answer: e.answer }));
      expect([e.id, g.ok ? 'ok' : (g as { reason: string }).reason]).toEqual([e.id, 'ok']);
    }
  });
});

describe('Vera guide: questions', () => {
  const CASES: [string, string][] = [
    ['What does Vera track?', 'tracking'],
    ['Can Vera see my banking app?', 'tracking'],
    ['Is my data private? What do you send to Google?', 'privacy'],
    ['How does Vera label videos?', 'labelling'],
    ['What is Gemini Nano doing on my phone?', 'labelling'],
    ['Why did Vera open a see-through sorting screen?', 'sorting'],
    ['What counts as brainrot?', 'brainrot_ai'],
    ['How does Vera know a video is AI generated?', 'brainrot_ai'],
    ['How many ads were in my feed?', 'content_signals'],
    ['Why did a box pop up while I was on TikTok?', 'checkin_brainrot'],
    ['How does Vera know I am lying down in bed?', 'checkin_lying'],
    ['There are too many check-ins, can I snooze them?', 'checkin_other'],
    ['Where can I change my daily video limit?', 'limits'],
    ['Who writes my daily plan?', 'plan'],
    ['How do freezes work?', 'streaks'],
    ['I missed a day, can I repair my streak?', 'streaks'],
    ['Can I change my reminder time?', 'reminders'],
    ['What quiet hours do you use?', 'reminders'],
    ['What break games are there?', 'breaks'],
    ['How do I turn off the Quran verse?', 'verse'],
    ['How do I delete my account?', 'account'],
    ['Can I use Vera as a guest?', 'account'],
    ['What do you remember about me, Lumi?', 'lumi'],
  ];

  it.each(CASES)('%s -> %s', (question, id) => {
    const ids = findGuide(question, null).map((e) => e.id);
    expect(ids).toContain(id);
    expect(ids.length).toBeLessThanOrEqual(2);
  });

  it.each(['What is the weather tomorrow?', 'Write my history essay', 'Who won the football game yesterday?'])('has nothing for %s', (q) => {
    expect(findGuide(q, null)).toEqual([]);
  });
});

describe('explain_vera tool', () => {
  it('returns the best topics as data', async () => {
    const r = await explainVera.run({ question: 'How do streak freezes work?' }, {} as never);
    expect(r.ok).toBe(true);
    const topics = (r.data as { topics: { id: string; answer: string; where: string }[] }).topics;
    expect(topics[0].id).toBe('streaks');
    expect(topics[0].where).toBe('Today tab');
  });

  it('takes a topic alone, and refuses unknown things', async () => {
    expect((await explainVera.run({ topic: 'verse' }, {} as never)).ok).toBe(true);
    expect((await explainVera.run({}, {} as never)).ok).toBe(false);
    const r = await explainVera.run({ question: 'what is the weather tomorrow' }, {} as never);
    expect(r.ok).toBe(false);
    expect(r.error).toContain(NOT_IN_GUIDE);
  });
});
