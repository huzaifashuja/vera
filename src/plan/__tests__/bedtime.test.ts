import { averageBedtimeMin, usualBedtimeMin } from '../bedtime';

describe('usual bedtime', () => {
  test('averages across midnight', () => {
    expect(averageBedtimeMin([23 * 60 + 30, 30])).toBe(0);
    expect(averageBedtimeMin([22 * 60, 23 * 60])).toBe(22 * 60 + 30);
    expect(averageBedtimeMin([])).toBeNull();
  });

  test('Health Connect comes first', () => {
    expect(usualBedtimeMin([21 * 60, 21 * 60 + 30], { capturedAt: '2026-11-15', bedtime: '00_01' })).toBe(21 * 60 + 15);
  });

  test('else the setup answer', () => {
    const at = (bedtime: 'before_22' | '22_23' | '23_00' | '00_01' | 'after_01') =>
      usualBedtimeMin([], { capturedAt: '2026-11-15', bedtime });
    expect(at('before_22')).toBe(22 * 60);
    expect(at('22_23')).toBe(22 * 60 + 30);
    expect(at('23_00')).toBe(23 * 60 + 30);
    expect(at('00_01')).toBe(30);
    expect(at('after_01')).toBe(90);
  });

  test('else none', () => {
    expect(usualBedtimeMin([], null)).toBeNull();
    expect(usualBedtimeMin([], { capturedAt: '2026-11-15' })).toBeNull();
  });
});
