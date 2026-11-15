import type { StoredBreak } from '../../db/breaks';
import { breakFromCloud, breakToCloud } from '../breaksMap';

const b: StoredBreak = {
  game: 'oasis_blocks',
  startedAt: 1794730000000,
  durationS: 181,
  completed: true,
  level: 4,
  score: 0.75,
  trigger: 'box',
};

describe('breaks to and from the account', () => {
  test('a break comes back as it was, level and score included', () => {
    expect(breakFromCloud(breakToCloud(b) as unknown as Record<string, unknown>)).toEqual(b);
  });

  test('a stopped break with no score and no trigger', () => {
    const quit = { ...b, completed: false, score: null, trigger: null };
    expect(breakFromCloud(breakToCloud(quit) as unknown as Record<string, unknown>)).toEqual(quit);
  });

  test('bigint started_at read back as a string still works', () => {
    expect(breakFromCloud({ ...breakToCloud(b), started_at: '1794730000000' } as unknown as Record<string, unknown>)?.startedAt).toBe(
      1794730000000,
    );
  });

  test('unknown games are dropped, odd values made safe', () => {
    expect(breakFromCloud({ ...breakToCloud(b), game: 'chess' } as unknown as Record<string, unknown>)).toBeNull();
    const odd = breakFromCloud({ ...breakToCloud(b), score: 3, trigger: 'ad' } as unknown as Record<string, unknown>);
    expect(odd?.score).toBe(1);
    expect(odd?.trigger).toBeNull();
  });
});
