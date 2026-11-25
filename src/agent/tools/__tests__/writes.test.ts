jest.mock('../../../../modules/accessibility-reader', () => ({
  __esModule: true,
  default: { setConfig: jest.fn(async () => {}) },
}));
const mockKv = new Map<string, string>();
jest.mock('../../../db/settings', () => ({
  kvGet: jest.fn(async (k: string) => mockKv.get(k) ?? null),
  kvSet: jest.fn(async (k: string, v: string) => void mockKv.set(k, v)),
}));

import AccessibilityReader from '../../../../modules/accessibility-reader';
import type { MemoryFact, MemoryStore } from '../../types';
import { forget, getMemory, remember, setMemoryStore } from '../memory';
import { setLimit, setReminder } from '../settings';
import { effectiveNudgesOff, nudgesOffWithSnooze, SNOOZE_KEY, SNOOZED_TYPES, snoozeCheckins } from '../snooze';
import { makeCtx, NOW } from './helpers';

beforeEach(() => {
  jest.clearAllMocks();
  mockKv.clear();
});

describe('set_limit', () => {
  it('describes the change with from and to', async () => {
    const ctx = makeCtx();
    expect(await setLimit.describe!({ key: 'brainrot_session_minutes', value: 8 }, ctx)).toEqual({
      ok: true,
      summary: 'Change brainrot per session from 10 min to 8 min',
    });
    expect(await setLimit.describe!({ key: 'daily_screen_minutes', value: 90 }, ctx)).toEqual({
      ok: true,
      summary: 'Change minutes per day from 2 h to 1 h 30 min',
    });
    const off = makeCtx({}, { reelDailyLimit: 0 });
    expect(await setLimit.describe!({ key: 'daily_videos', value: 80 }, off)).toEqual({ ok: true, summary: 'Set videos per day to 80' });
  });

  it.each([
    [{ key: 'brainrot_session_minutes', value: 4 }],
    [{ key: 'brainrot_session_minutes', value: 21 }],
    [{ key: 'daily_videos', value: 19 }],
    [{ key: 'daily_videos', value: 301 }],
    [{ key: 'daily_screen_minutes', value: 29 }],
    [{ key: 'daily_screen_minutes', value: 481 }],
    [{ key: 'long_session_minutes', value: 20 }],
    [{ key: 'brainrot_session_minutes', value: 7.5 }],
    [{ key: 'brainrot_session_minutes', value: 10 }], // already the value
  ])('rejects %o', async (args) => {
    expect((await setLimit.describe!(args, makeCtx())).ok).toBe(false);
    const ctx = makeCtx();
    expect((await setLimit.run(args, ctx)).ok).toBe(false);
    expect(ctx.updateSetting).not.toHaveBeenCalled();
  });

  it('saves like the Feed steppers: the value, and the limit becomes the user’s', async () => {
    const ctx = makeCtx();
    const r = await setLimit.run({ key: 'brainrot_session_minutes', value: 8 }, ctx);
    expect(ctx.updateSetting).toHaveBeenCalledWith('brainrotLimitMin', 8);
    expect(ctx.updateSetting).toHaveBeenCalledWith('limitsByUser', ['brainrot_minutes']);
    expect(r.cards).toEqual([{ type: 'limit', key: 'brainrot_minutes', label: 'Brainrot per session', from: 10, to: 8, unit: 'min' }]);
  });
});

describe('set_reminder', () => {
  it('sets the reminder time', async () => {
    const ctx = makeCtx();
    expect(await setReminder.describe!({ time: '8:30' }, ctx)).toEqual({ ok: true, summary: 'Set your daily reminder to 08:30' });
    const r = await setReminder.run({ time: '19:15' }, ctx);
    expect(ctx.updateSetting).toHaveBeenCalledWith('reminderMinutes', 19 * 60 + 15);
    expect(ctx.updateSetting).toHaveBeenCalledTimes(1);
    expect(r.cards).toEqual([{ type: 'reminder', atMin: 1155 }]);
  });

  it('turns reminders on when they were off, and says so', async () => {
    const ctx = makeCtx({}, { types: { reminder: false, atRisk: true, recovery: true, reengage: true } });
    expect(await setReminder.describe!({ time: '18:00' }, ctx)).toEqual({ ok: true, summary: 'Set your daily reminder to 18:00 and turn reminders on' });
    await setReminder.run({ time: '18:00' }, ctx);
    expect(ctx.updateSetting).toHaveBeenCalledWith('types', expect.objectContaining({ reminder: true }));
  });

  it.each(['25:00', '7pm', '', 730, '23:30', '06:00'])('rejects %p (bad format or quiet hours)', async (time) => {
    const ctx = makeCtx();
    expect((await setReminder.describe!({ time }, ctx)).ok).toBe(false);
    expect((await setReminder.run({ time }, ctx)).ok).toBe(false);
    expect(ctx.updateSetting).not.toHaveBeenCalled();
  });
});

describe('snooze_checkins', () => {
  it('pauses every check-in but distress until the time is up', async () => {
    const ctx = makeCtx({}, { nudgesOff: ['late_night'] });
    expect(await snoozeCheckins.describe!({ minutes: 60 }, ctx)).toEqual({
      ok: true,
      summary: 'Pause scrolling check-ins for 1 hour, until 15:30',
    });
    const r = await snoozeCheckins.run({ minutes: 60 }, ctx);
    expect(r.ok).toBe(true);
    const until = NOW.getTime() + 60 * 60_000;
    expect(mockKv.get(SNOOZE_KEY)).toBe(String(until));
    const sent = jest.mocked(AccessibilityReader.setConfig).mock.calls[0][0].nudgesOff!;
    expect(sent).toEqual(expect.arrayContaining(['late_night', 'brainrot', 'reel_limit', 'screen_time', 'in_bed']));
    expect(sent).not.toContain('distress');
    // The user's own settings are untouched.
    expect(ctx.updateSetting).not.toHaveBeenCalled();
  });

  it('AppState keeps the snooze while it runs and ends it after', async () => {
    mockKv.set(SNOOZE_KEY, String(NOW.getTime() + 30 * 60_000));
    const during = await effectiveNudgesOff({ nudgesOff: ['late_night'] }, NOW.getTime());
    expect(during.sort()).toEqual([...SNOOZED_TYPES].sort());
    const after = await effectiveNudgesOff({ nudgesOff: ['late_night'] }, NOW.getTime() + 31 * 60_000);
    expect(after).toEqual(['late_night']);
    expect(mockKv.get(SNOOZE_KEY)).toBe('0');
    expect(nudgesOffWithSnooze([], null, 0)).toEqual([]);
  });

  it('accepts only 30, 60 or 120, and not when check-ins are off', async () => {
    for (const minutes of [15, 45, 240, '1 hour', undefined]) {
      expect((await snoozeCheckins.describe!({ minutes }, makeCtx())).ok).toBe(false);
    }
    expect((await snoozeCheckins.describe!({ minutes: 30 }, makeCtx({}, { nudgesEnabled: false }))).ok).toBe(false);
    expect((await snoozeCheckins.run({ minutes: 45 }, makeCtx())).ok).toBe(false);
    expect(AccessibilityReader.setConfig).not.toHaveBeenCalled();
  });

  it('undoes the stored end when native fails', async () => {
    jest.mocked(AccessibilityReader.setConfig).mockRejectedValueOnce(new Error('x'));
    expect((await snoozeCheckins.run({ minutes: 30 }, makeCtx())).ok).toBe(false);
    expect(mockKv.get(SNOOZE_KEY)).toBe('0');
  });
});

describe('memory tools', () => {
  function fakeStore(initial: string[] = []): MemoryStore {
    let facts: MemoryFact[] = initial.map((text, i) => ({ id: `m${i}`, text, createdAt: i }));
    return {
      list: async () => facts,
      add: async (text) => {
        const f = { id: `m${facts.length + 10}`, text, createdAt: 99 };
        facts = [...facts, f];
        return f;
      },
      remove: async (id) => void (facts = facts.filter((f) => f.id !== id)),
      clear: async () => void (facts = []),
    };
  }

  afterEach(() => setMemoryStore(null));

  it('fails cleanly without a store', async () => {
    expect((await getMemory.run({}, makeCtx())).ok).toBe(false);
    expect((await remember.describe!({ text: 'I work nights' }, makeCtx())).ok).toBe(false);
  });

  it('lists, remembers and forgets with confirm summaries and memory cards', async () => {
    setMemoryStore(fakeStore(['I work night shifts']));
    const ctx = makeCtx();
    const list = await getMemory.run({}, ctx);
    expect(list.cards).toEqual([{ type: 'memory', facts: [{ id: 'm0', text: 'I work night shifts' }] }]);

    expect(await remember.describe!({ text: '  I walk my dog at 7  ' }, ctx)).toEqual({ ok: true, summary: "Remember: 'I walk my dog at 7'" });
    const added = await remember.run({ text: 'I walk my dog at 7' }, ctx);
    expect(added.data).toMatchObject({ text: 'I walk my dog at 7', count: 2 });
    expect(ctx.onDataChanged).toHaveBeenCalled();

    expect(await forget.describe!({ id: 'm0' }, ctx)).toEqual({ ok: true, summary: "Forget: 'I work night shifts'" });
    const gone = await forget.run({ id: 'm0' }, ctx);
    expect(gone.data).toMatchObject({ forgot: 'm0', count: 1 });
  });

  it('refuses duplicates, a full memory, bad text and unknown ids', async () => {
    setMemoryStore(fakeStore(['I work night shifts']));
    expect((await remember.describe!({ text: 'i work night shifts.' }, makeCtx())).ok).toBe(false);
    expect((await remember.describe!({ text: 'ok' }, makeCtx())).ok).toBe(false);
    expect((await remember.describe!({ text: 'x'.repeat(161) }, makeCtx())).ok).toBe(false);
    const unknown = await forget.describe!({ id: 'zz' }, makeCtx());
    expect(!unknown.ok && unknown.error).toContain('m0 (I work night shifts)');

    setMemoryStore(fakeStore(Array.from({ length: 20 }, (_, i) => `Fact number ${i}`)));
    const full = await remember.run({ text: 'One more thing' }, makeCtx());
    expect(full.ok).toBe(false);
    expect(full.error).toContain('full');
  });
});
