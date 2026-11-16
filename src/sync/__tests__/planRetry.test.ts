import { nextRetry, readRetry, RETRY_MS, shouldAsk } from '../planRetry';

const day = '2026-11-16';
const t0 = Date.UTC(2026, 10, 16, 12, 0);

describe('asking for the plan again after a fallback', () => {
  test('waits 30 minutes, then asks', () => {
    const r = nextRetry(day, t0);
    expect(shouldAsk(r, day, t0 + 60_000)).toBe(false);
    expect(shouldAsk(r, day, t0 + RETRY_MS - 1)).toBe(false);
    expect(shouldAsk(r, day, t0 + RETRY_MS)).toBe(true);
  });

  test('pull to refresh asks at once', () => {
    expect(shouldAsk(nextRetry(day, t0), day, t0 + 1000, true)).toBe(true);
  });

  test("yesterday's wait never blocks today's first plan", () => {
    expect(shouldAsk(nextRetry('2026-11-15', t0), day, t0)).toBe(true);
    expect(shouldAsk(null, day, t0)).toBe(true);
  });

  test('reads only a well-formed saved wait', () => {
    expect(readRetry(JSON.stringify(nextRetry(day, t0)))).toEqual({ day, after: t0 + RETRY_MS });
    expect(readRetry(null)).toBeNull();
    expect(readRetry('{"day":1}')).toBeNull();
    expect(readRetry('nope')).toBeNull();
  });
});
