jest.mock('../../db', () => ({ getDb: jest.fn() }));
jest.mock('../../db/settings', () => ({}));

import { readMemory } from '../phoneMemory';

describe('phone memory', () => {
  test('keeps the phone settings and the verse choice', () => {
    const m = readMemory(
      JSON.stringify({
        sources: { capture: true, usage: true, health: true },
        health: { steps: true, sleep: true, exercise: false, restingHr: false },
        modelWifiOnly: false,
        faithVerse: true,
        faithHistory: '[{"day":"2026-11-15","key":"103:1-3"}]',
      }),
    );
    expect(m).toEqual({
      sources: { capture: true, usage: true, health: true },
      health: { steps: true, sleep: true, exercise: false, restingHr: false },
      modelWifiOnly: false,
      faithVerse: true,
      faithHistory: '[{"day":"2026-11-15","key":"103:1-3"}]',
    });
  });

  test('an unanswered verse question stays unanswered', () => {
    expect(readMemory(JSON.stringify({ modelWifiOnly: true }))).toEqual({ modelWifiOnly: true });
  });

  test('broken or partial values are left out', () => {
    expect(readMemory(null)).toBeNull();
    expect(readMemory('{nope')).toBeNull();
    expect(readMemory(JSON.stringify({ health: { steps: 'yes' }, faithVerse: 1 }))).toEqual({});
  });
});
