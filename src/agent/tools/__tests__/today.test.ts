jest.mock('../../../db/actions', () => ({
  getActionsForDay: jest.fn(),
  restoreActions: jest.fn(async () => {}),
  setActionDone: jest.fn(async () => {}),
}));
jest.mock('../../../db/plans', () => ({ getPlanForDay: jest.fn(async () => null) }));
jest.mock('../../../db/streak', () => ({ recomputeStreak: jest.fn() }));
jest.mock('../../../sync', () => ({ ensureTodayActions: jest.fn(async () => {}) }));
jest.mock('../../../sync/actions', () => ({ pushActions: jest.fn(async () => true) }));
jest.mock('../../../streak/notifications', () => ({ rescheduleNotifications: jest.fn(async () => []) }));

import { getActionsForDay, restoreActions, setActionDone } from '../../../db/actions';
import { getPlanForDay } from '../../../db/plans';
import { recomputeStreak } from '../../../db/streak';
import { ensureTodayActions } from '../../../sync';
import { pushActions } from '../../../sync/actions';
import { getToday, markActionDone, swapAction } from '../today';
import { makeCtx, row, streakResult, TODAY } from './helpers';

const rows = jest.mocked(getActionsForDay);

beforeEach(() => {
  jest.clearAllMocks();
  rows.mockResolvedValue([row(), row({ id: 'a2', title: 'Phone out of the bedroom', behavior: 'sleep', minutes: 2, done_at: 1 })]);
  jest.mocked(recomputeStreak).mockResolvedValue(streakResult() as never);
});

describe('get_today', () => {
  it('returns the actions with done state, the note and the streak, plus a plan card', async () => {
    jest.mocked(getPlanForDay).mockResolvedValue({ day: TODAY, plan: { actions: [], note: 'Short walks today.' }, model: 'm', fetchedAt: 0 });
    const r = await getToday.run({}, makeCtx());
    expect(ensureTodayActions).toHaveBeenCalled();
    expect(r.ok).toBe(true);
    expect(r.data).toEqual({
      day: TODAY,
      actions: [
        { id: 'a1', title: 'Walk 10 minutes', minutes: 10, behavior: 'movement', done: false },
        { id: 'a2', title: 'Phone out of the bedroom', minutes: 2, behavior: 'sleep', done: true },
      ],
      planned: 2,
      done: 1,
      note: 'Short walks today.',
      streak: { current: 4, longest: 9, freezes: 1, todayDone: false },
    });
    expect(r.cards?.[0]).toMatchObject({ type: 'plan', day: TODAY });
    // The plan's reasons and techniques are not sent back.
    expect(JSON.stringify(r)).not.toContain('Plan reason');
  });

  it('skips writing a plan when there are no goals', async () => {
    await getToday.run({}, makeCtx({}, { goals: [] }));
    expect(ensureTodayActions).not.toHaveBeenCalled();
  });
});

describe('swap_action', () => {
  const args = { action_id: 'a1', new_title: 'Stretch for 5 minutes', minutes: 5 };

  it('describes the swap in one sentence', async () => {
    expect(await swapAction.describe!(args, makeCtx())).toEqual({
      ok: true,
      summary: "Swap 'Walk 10 minutes' for 'Stretch for 5 minutes' (5 min)",
    });
  });

  it('lists today ids for an unknown id', async () => {
    const r = await swapAction.describe!({ ...args, action_id: 'nope' }, makeCtx());
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toContain('a1 (Walk 10 minutes)');
    expect(!r.ok && r.error).toContain('a2 (Phone out of the bedroom)');
  });

  it.each([
    [{ minutes: 1 }, 'minutes'],
    [{ minutes: 31 }, 'minutes'],
    [{ minutes: 4.5 }, 'minutes'],
    [{ minutes: 'lots' }, 'minutes'],
    [{ new_title: 'x' }, 'too short'],
    [{ new_title: 'a'.repeat(61) }, 'too long'],
    [{ new_title: 42 }, 'text'],
    [{ action_id: 'a2' }, 'already done'],
    [{ new_title: 'walk 10 minutes', minutes: 10 }, 'same'],
  ])('rejects %o', async (over, msg) => {
    const r = await swapAction.describe!({ ...args, ...over }, makeCtx());
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toContain(msg);
  });

  it('cleans the title: no long dashes, no emoji, one line', async () => {
    const r = await swapAction.describe!({ ...args, new_title: 'Stretch — gently\n😀' }, makeCtx());
    expect(r).toEqual({ ok: true, summary: "Swap 'Walk 10 minutes' for 'Stretch - gently' (5 min)" });
  });

  it('rewrites the row in place, keeps id, goal and source, drops the old target, and syncs', async () => {
    const ctx = makeCtx();
    const r = await swapAction.run(args, ctx);
    expect(r.ok).toBe(true);
    expect(restoreActions).toHaveBeenCalledWith([
      expect.objectContaining({
        id: 'a1',
        day: TODAY,
        behavior: 'movement',
        source: 'plan',
        title: 'Stretch for 5 minutes',
        minutes: 5,
        why: '',
        technique: '',
        metric: null,
        target: null,
        measured: null,
        done_at: null,
        user_set: 1,
      }),
    ]);
    expect(pushActions).toHaveBeenCalledWith([TODAY]);
    expect(ctx.onDataChanged).toHaveBeenCalled();
    expect(r.cards?.[0].type).toBe('plan');
  });

  it('re-validates in run', async () => {
    const r = await swapAction.run({ ...args, minutes: 99 }, makeCtx());
    expect(r.ok).toBe(false);
    expect(restoreActions).not.toHaveBeenCalled();
  });
});

describe('mark_action_done', () => {
  it('describes and runs like the tick on Today', async () => {
    const ctx = makeCtx();
    expect(await markActionDone.describe!({ action_id: 'a1' }, ctx)).toEqual({ ok: true, summary: "Mark 'Walk 10 minutes' as done" });
    jest.mocked(recomputeStreak).mockResolvedValue(streakResult({ current: 5, todayDone: true }) as never);
    const r = await markActionDone.run({ action_id: 'a1' }, ctx);
    expect(setActionDone).toHaveBeenCalledWith('a1', true, ctx.now.getTime());
    expect(pushActions).toHaveBeenCalledWith([TODAY]);
    expect(ctx.onDataChanged).toHaveBeenCalled();
    expect(r.data).toMatchObject({ done: 'a1', streak: 5 });
    expect(r.cards?.map((c) => c.type)).toEqual(['plan', 'streak']);
  });

  it('refuses a done action and an unknown id', async () => {
    const done = await markActionDone.run({ action_id: 'a2' }, makeCtx());
    expect(done).toMatchObject({ ok: false });
    const unknown = await markActionDone.describe!({ action_id: 42 }, makeCtx());
    expect(unknown.ok).toBe(false);
    expect(setActionDone).not.toHaveBeenCalled();
  });
});
