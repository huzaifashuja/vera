import type { ActionRow } from '../../db/actions';
import { fromCloud, inList, toCloud } from '../actionsMap';

const row: ActionRow = {
  id: '2026-11-15:walk',
  day: '2026-11-15',
  title: 'Walk 1,500 steps today',
  behavior: 'movement',
  why: 'A small start',
  minutes: 15,
  technique: 'After lunch',
  source: 'plan',
  done_at: 1794730000000,
  metric: 'steps',
  target: 1500,
  measured: 1620,
  auto_done: 1,
  settled: 0,
  user_set: 0,
};

describe('actions to and from the account', () => {
  test('a done task comes back exactly as it was', () => {
    expect(fromCloud(toCloud(row) as unknown as Record<string, unknown>)).toEqual(row);
  });

  test('an open task stays open', () => {
    const open = { ...row, done_at: null, auto_done: 0, metric: null, target: null, measured: null };
    expect(fromCloud(toCloud(open) as unknown as Record<string, unknown>)).toEqual(open);
  });

  test('flags become booleans on the server', () => {
    expect(toCloud(row)).toMatchObject({ auto_done: true, settled: false, user_set: false });
  });

  test('bigint done_at read back as a string still works', () => {
    expect(fromCloud({ ...toCloud(row), done_at: '1794730000000' } as unknown as Record<string, unknown>)?.done_at).toBe(1794730000000);
  });

  test('malformed rows are dropped and unknown metrics cleared', () => {
    expect(fromCloud({ id: 1, day: '2026-11-15', title: 'x' })).toBeNull();
    expect(fromCloud({ id: 'a', day: 'yesterday', title: 'x' })).toBeNull();
    expect(fromCloud({ ...toCloud(row), metric: 'weight' } as unknown as Record<string, unknown>)?.target).toBeNull();
  });

  test('ids are quoted for the delete filter', () => {
    expect(inList(['2026-11-15:a', 'b"c'])).toBe('("2026-11-15:a","b\\"c")');
  });
});
