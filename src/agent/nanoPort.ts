import AccessibilityReader from '../../modules/accessibility-reader';
import type { NanoPort } from './types';

/**
 * Gemini Nano on the phone for Lumi's private replies (docs/AGENT.md, the "private" route), through
 * the native NanoChat (Firebase AI Logic, ONLY_ON_DEVICE). There is no cloud fallback here by
 * design: when Nano cannot run, generate() rejects and the agent answers with a written reply.
 * Availability is cached briefly, since AICore's status rarely changes within a conversation.
 */
const STATUS_TTL_MS = 60_000;
const DEFAULT_TOKENS = 160;

let cached: { value: boolean; at: number } | null = null;

export const nanoPort: NanoPort = {
  async available() {
    const now = Date.now();
    if (cached && now - cached.at < STATUS_TTL_MS) return cached.value;
    let value = false;
    try {
      value = await AccessibilityReader.nanoAvailable();
    } catch {
      value = false;
    }
    cached = { value, at: now };
    return value;
  },

  async generate(prompt, opts) {
    const text = await AccessibilityReader.nanoGenerate(prompt, opts?.maxTokens ?? DEFAULT_TOKENS);
    if (typeof text !== 'string' || text.trim().length === 0) throw new Error('empty answer from Gemini Nano');
    return text.trim();
  },
};

/** Tests and the Capture screen: forget the cached status (e.g. after Nano finished downloading). */
export function resetNanoStatus(): void {
  cached = null;
}
