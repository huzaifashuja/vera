import { BACKUP_MODEL_MS, FIRST_MODEL_MS, MIN_TRY_MS, modelChain, PLAN_BUDGET_MS, stopsChain, thinkingFor, timeoutFor } from '../models';

describe('model chain', () => {
  test('configured model first, retired models gone, an alias last', () => {
    const chain = modelChain('gemini-3.5-flash');
    expect(chain[0]).toBe('gemini-3.5-flash');
    expect(chain).toContain('gemini-3.5-flash-lite');
    expect(chain).not.toContain('gemini-2.5-flash-lite');
    expect(chain[chain.length - 1]).toBe('gemini-flash-lite-latest');
    expect(new Set(chain).size).toBe(chain.length);
  });

  test('an unset or empty GEMINI_MODEL falls back to the default', () => {
    expect(modelChain(undefined)[0]).toBe('gemini-3.5-flash');
    expect(modelChain('')[0]).toBe('gemini-3.5-flash');
    expect(modelChain('gemini-3.8-flash')[0]).toBe('gemini-3.8-flash');
  });
});

describe('time budget', () => {
  test('the whole chain stays inside the app wait (45 s)', () => {
    expect(PLAN_BUDGET_MS).toBeLessThan(45_000);
    // Worst case: every model uses all of its time.
    let elapsed = 0;
    for (let i = 0; i < 10; i++) {
      const t = timeoutFor(i, elapsed);
      if (t == null) break;
      elapsed += t;
    }
    expect(elapsed).toBeLessThanOrEqual(PLAN_BUDGET_MS);
  });

  test('20 s per model, the rest of the 40 s for the last, nothing when time is nearly up', () => {
    expect(timeoutFor(0, 0)).toBe(20_000);
    expect(timeoutFor(1, FIRST_MODEL_MS)).toBe(BACKUP_MODEL_MS);
    expect(timeoutFor(2, 30_000)).toBe(10_000);
    expect(timeoutFor(3, PLAN_BUDGET_MS - MIN_TRY_MS + 1)).toBeNull();
  });

  test('a fast failure (an overloaded 503) leaves time for the next model', () => {
    expect(timeoutFor(1, 3_000)).toBe(BACKUP_MODEL_MS);
  });
});

describe('model settings and errors', () => {
  test('thinking settings each model accepts', () => {
    expect(thinkingFor('gemini-3.5-flash')).toEqual({ thinkingLevel: 'low' });
    expect(thinkingFor('gemini-2.5-flash')).toEqual({ thinkingBudget: 0 });
    expect(thinkingFor('gemini-flash-lite-latest')).toBeUndefined();
  });

  test('only a bad key stops the chain; overload, retirement and timeouts move on', () => {
    expect(stopsChain('Error: Gemini 403: permission denied')).toBe(true);
    expect(stopsChain('Error: Gemini 400: API key not valid. Please pass a valid API key.')).toBe(true);
    expect(stopsChain('Error: Gemini 503: high demand')).toBe(false);
    expect(stopsChain('Error: Gemini 404: no longer available')).toBe(false);
    expect(stopsChain('Error: Gemini 400: Unknown name "thinkingLevel"')).toBe(false);
    expect(stopsChain('TimeoutError: Signal timed out.')).toBe(false);
    expect(stopsChain('AIError: [403] App Check token is invalid')).toBe(true);
    expect(stopsChain('AIError: api-not-enabled: enable the Gemini Developer API')).toBe(true);
  });
});
