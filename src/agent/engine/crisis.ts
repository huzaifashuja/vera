import type { SupportInfo, Turn } from '../types';
import { normalize } from './router';

/**
 * Crisis mode (docs/AGENT.md, crisis route). After a crisis message the rest of the conversation
 * stays in crisis mode until the user clears it or CRISIS_MODE_MS passes since the last crisis
 * reply that carried the support card. In crisis mode nothing reaches the cloud, and no break,
 * game, streak, plan or limit is offered. Pure and unit tested.
 */

export const CRISIS_MODE_MS = 24 * 60 * 60_000;

const hasSupportCard = (t: Turn) => (t.cards ?? []).some((c) => c.type === 'support');

/** True while the conversation is in crisis mode. */
export function inCrisisMode(history: Turn[], now: number): boolean {
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const t = history[i];
    if (t.role === 'lumi' && t.route === 'crisis' && hasSupportCard(t)) return now - t.ts < CRISIS_MODE_MS;
  }
  return false;
}

/** The crisis turns of the current crisis conversation (from its first support card on). */
export function crisisThread(history: Turn[]): Turn[] {
  let start = -1;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const t = history[i];
    if (t.role === 'lumi' && t.route !== 'crisis') break;
    if (t.role === 'lumi' && hasSupportCard(t)) start = i;
  }
  if (start < 0) return [];
  // The user message that started it comes just before Lumi's first crisis reply.
  return history.slice(Math.max(0, start - 1));
}

export type CrisisFollowUp = 'unsafe' | 'safe' | 'contact' | 'talk';

const UNSAFE = /\bnot safe\b|\bunsafe\b|\b(don'?t|do not|dont) feel safe\b|\b(i'?m|i am|im) in danger\b|^(no|nope|not really)[.!]*$/;
const SAFE = /\b(i'?m|i am|im) (safe|okay|ok|alright|all right)\b|^safe\b|^(yes|yeah|yep|yup|i think so)\b/;

const asksSafety = (t: Turn | undefined) => !!t && /are you safe right now\?/i.test(t.text);

/**
 * What a message in crisis mode is: "I'm not safe", "I'm safe for now", a request to reach the
 * contact ("Text Anna", "call my sister"), or anything else (listening). A bare "yes" or "no"
 * counts only as the answer to "Are you safe right now?".
 */
export function crisisFollowUp(text: string, lastLumi: Turn | undefined, info: SupportInfo): CrisisFollowUp {
  const n = normalize(text);
  const bare = /^(yes|yeah|yep|yup|no|nope|not really|i think so)[.!]*$/.test(n);
  if (bare && !asksSafety(lastLumi)) return 'talk';
  if (UNSAFE.test(n)) return 'unsafe';
  if (SAFE.test(n)) return 'safe';
  const name = info.contact ? normalize(info.contact.name) : null;
  if (/^(text|call|message|phone|ring)\b/.test(n) && n.split(' ').length <= 5) return 'contact';
  if (name && new RegExp(`\\b(text|call|message|phone|ring) ${escape(name)}\\b`).test(n)) return 'contact';
  return 'talk';
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Removes the trusted contact from text that goes to Nano (the conversation so far may name
 * them in Lumi's own replies): the contact is never put in any prompt.
 */
export function redactContact(text: string, info: SupportInfo): string {
  if (!info.contact) return text;
  let out = text;
  const name = info.contact.name.trim();
  if (name) out = out.replace(new RegExp(escape(name), 'gi'), 'the person you trust');
  const digits = info.contact.phone.replace(/\D/g, '');
  if (digits.length >= 6) {
    // Any spelling of the number: digits with spaces, dashes or a + between them.
    const loose = digits.split('').join('[\\s\\-+().]*');
    out = out.replace(new RegExp(`\\+?${loose}`, 'g'), 'their number');
  }
  return out;
}
