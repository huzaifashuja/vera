// Which Gemini models the plan (generatePlan.ts) tries, in order, and how long each may take. Pure, unit tested
// (__tests__/models.test.ts). Google retires and overloads models often, so one bad model must
// never block a plan, and the whole chain must answer before the app stops waiting (45 s,
// src/sync/index.ts). Gemini is sometimes slow under load, so each model gets up to 20 s.

/** The chain: the configured model, then working backups. A "-latest" alias is the last resort:
 *  it follows Google's current model, so a retirement cannot break the chain. */
export function modelChain(configured: string | undefined): string[] {
  return [
    ...new Set([
      configured || "gemini-3.5-flash",
      "gemini-3.5-flash",
      // Fast and available; answers in about 9 s when the larger models are overloaded.
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
      "gemini-flash-lite-latest",
    ]),
  ];
}

/** All models together: the app waits 45 s, and saving the plan needs a moment after. */
export const PLAN_BUDGET_MS = 40_000;
/** Each model's longest try: the first, and each backup while the budget lasts. */
export const FIRST_MODEL_MS = 20_000;
export const BACKUP_MODEL_MS = 20_000;
/** Less time than this left: not worth starting another model. */
export const MIN_TRY_MS = 4_000;

/** How long model number [index] may take, given the time already used; null to stop trying. */
export function timeoutFor(index: number, elapsedMs: number): number | null {
  const left = PLAN_BUDGET_MS - elapsedMs;
  if (left < MIN_TRY_MS) return null;
  return Math.min(index === 0 ? FIRST_MODEL_MS : BACKUP_MODEL_MS, left);
}

/** Thinking settings by model: Gemini 2.x takes a token budget, 3.x a level; aliases get none. */
export function thinkingFor(model: string): Record<string, unknown> | undefined {
  if (model.endsWith("-latest")) return undefined;
  return model.startsWith("gemini-2") ? { thinkingBudget: 0 } : { thinkingLevel: "low" };
}

/**
 * Errors that mean every model will fail the same way: stop at once. Through Firebase AI Logic
 * that is a missing or rejected App Check token, a project without the Gemini API turned on, or a
 * blocked key.
 */
export function stopsChain(error: string): boolean {
  return (
    /Gemini (401|403)/.test(error) ||
    /(401|403)/.test(error) ||
    /API key not valid|API_KEY_INVALID|PERMISSION_DENIED|api-not-enabled|App ?Check/i.test(error)
  );
}
