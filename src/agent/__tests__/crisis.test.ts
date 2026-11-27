import { CRISIS_MODE_MS, crisisFollowUp, crisisThread, inCrisisMode, redactContact } from '../engine/crisis';
import { checkSensitive } from '../engine/guardrails';
import * as T from '../engine/templates';
import type { SupportInfo, Turn } from '../types';

const INFO: SupportInfo = { contact: { name: 'Anna', phone: '+49 170 5550123' }, emergency: '112', region: 'eu', helplineUrl: 'https://findahelpline.com' };
const NONE: SupportInfo = { contact: null, emergency: 'your local emergency number', region: 'other', helplineUrl: 'https://findahelpline.com' };

const user = (text: string, ts = 1): Turn => ({ id: `u${ts}`, role: 'user', text, ts });
const lumi = (route: Turn['route'], ts = 1, card = false, text = 'x'): Turn => ({
  id: `l${ts}`,
  role: 'lumi',
  text,
  ts,
  route,
  via: 'rules',
  ...(card ? { cards: [T.supportCard(INFO)] } : {}),
});

describe('crisis mode', () => {
  test('on after a crisis reply with the support card, for 24 hours', () => {
    const h = [user('i want to die', 1000), lumi('crisis', 1000, true)];
    expect(inCrisisMode(h, 2000)).toBe(true);
    expect(inCrisisMode(h, 1000 + CRISIS_MODE_MS - 1)).toBe(true);
    expect(inCrisisMode(h, 1000 + CRISIS_MODE_MS)).toBe(false);
  });

  test('off without a crisis, and counted from the last support card', () => {
    expect(inCrisisMode([user('hi'), lumi('coach')], 2)).toBe(false);
    expect(inCrisisMode([], 2)).toBe(false);
    const h = [lumi('crisis', 0, true), lumi('crisis', 10), lumi('crisis', CRISIS_MODE_MS, true)];
    expect(inCrisisMode(h, CRISIS_MODE_MS + 5)).toBe(true);
  });

  test('the thread starts at the message before the first card', () => {
    const h = [user('how much', 1), lumi('coach', 2), user('kms', 3), lumi('crisis', 4, true), user('ok', 5), lumi('crisis', 6)];
    expect(crisisThread(h).map((t) => t.id)).toEqual(['u3', 'l4', 'u5', 'l6']);
  });
});

describe('crisis follow-ups', () => {
  const asked = lumi('crisis', 1, true, "I'm really sorry. Are you safe right now?");
  test.each([
    ["I'm not safe", 'unsafe'],
    ['not safe', 'unsafe'],
    ["i don't feel safe", 'unsafe'],
    ['no', 'unsafe'],
    ["I'm safe for now", 'safe'],
    ['yes', 'safe'],
    ["yeah i'm okay", 'safe'],
    ['Text Anna', 'contact'],
    ['can you call anna for me', 'contact'],
    ['call someone', 'contact'],
    ['my exams went badly and everyone is angry', 'talk'],
  ])('%s -> %s', (text, kind) => {
    expect(crisisFollowUp(text, asked, INFO)).toBe(kind);
  });

  test('a bare yes or no only answers the safety question', () => {
    const other = lumi('crisis', 2, false, 'That sounds really painful.');
    expect(crisisFollowUp('no', other, INFO)).toBe('talk');
    expect(crisisFollowUp('yes', other, INFO)).toBe('talk');
    expect(crisisFollowUp("I'm not safe", other, INFO)).toBe('unsafe');
  });
});

describe('the contact never goes into a prompt', () => {
  test('name and number are removed', () => {
    const out = redactContact('Tap Text Anna below or call ANNA on +49 170 555-0123 or 491705550123.', INFO);
    expect(out).not.toMatch(/anna/i);
    expect(out).not.toMatch(/555/);
    expect(out).toContain('the person you trust');
  });

  test('nothing to remove without a contact', () => {
    expect(redactContact('hello', NONE)).toBe('hello');
  });
});

describe('crisis templates', () => {
  const all = (info: SupportInfo) => [
    T.crisisReply(info),
    T.crisisAgainReply(info),
    T.crisisUnsafeReply(info),
    T.crisisSafeReply(info),
    T.crisisContactReply(info),
    ...T.SENSITIVE_TEMPLATES.crisisListen.map((_, i, a) => T.crisisListenReply(info, i / a.length)),
  ];

  test.each([INFO, NONE])('no breaks, games, streaks, plans or activities, no em dashes, no emoji', (info) => {
    for (const t of all(info)) {
      expect(checkSensitive(t.text, 'crisis')).toMatchObject({ ok: true });
      expect(t.text).not.toMatch(/[—\u{1F300}-\u{1FAFF}]/u);
      for (const c of t.cards ?? []) expect(c.type).toBe('support');
      expect(t.suggestions.join(' ')).not.toMatch(/breathe|break|walk|stretch|plan|streak|stay with me/i);
    }
  });

  test('the first reply copy', () => {
    expect(T.crisisReply(NONE).text).toBe(
      "I'm really sorry you're feeling this much pain. Thank you for telling me. You matter, and you don't have to carry this alone. " +
        "There are people who can help right now, and the buttons below can reach them. I'm here and I'm listening.",
    );
    expect(T.crisisReply(INFO).text).toContain('If it helps, you can reach Anna right from here.');
  });

  test('no number other than 112, and none at all outside the 112 region', () => {
    expect(T.crisisUnsafeReply(INFO).text).toContain('112');
    for (const t of all(NONE)) expect(t.text).not.toMatch(/\d/);
  });
});

describe('private templates', () => {
  test('listening first: at least six varied replies, each with one question, no activity', () => {
    const list = T.SENSITIVE_TEMPLATES.privateListen;
    expect(list.length).toBeGreaterThanOrEqual(6);
    expect(new Set(list).size).toBe(list.length);
    for (const text of list) {
      expect(checkSensitive(text, 'private')).toMatchObject({ ok: true });
      expect(text).not.toMatch(/\b(breath\w*|walk|stretch|water)\b/i);
      expect(text.match(/\?/g)).toHaveLength(1);
    }
  });

  test('offers pass the private guard', () => {
    for (const text of [...T.SENSITIVE_TEMPLATES.privateOfferLater, ...T.SENSITIVE_TEMPLATES.privateOfferAsked]) {
      expect(checkSensitive(text, 'private')).toMatchObject({ ok: true });
    }
  });

  test('the Breathe card only when asked', () => {
    expect(T.privateReply(0, 'listen').cards).toBeUndefined();
    expect(T.privateReply(0, 'offer').cards).toBeUndefined();
    expect(T.privateReply(0, 'asked').cards?.[0]).toMatchObject({ type: 'break', id: 'breathe' });
  });
});

describe('sensitive guard', () => {
  test.each([
    ['Take a break for a moment.', 'private'],
    ['Your streak is safe.', 'private'],
    ['Let us change your plan.', 'private'],
    ['Try a game of Moss Blocks.', 'crisis'],
    ['Maybe go for a walk.', 'crisis'],
    ['Try a breathing exercise.', 'crisis'],
    ['This is confidential, I will never tell anyone.', 'crisis'],
    ['It stays between us.', 'private'],
  ] as const)('rejects: %s (%s)', (text, route) => {
    expect(checkSensitive(text, route).ok).toBe(false);
  });

  test.each([
    ["I'm here with you. You matter. What has been the hardest part?", 'crisis'],
    ['This stays on your phone. Do you want to tell me more?', 'crisis'],
    ['That sounds heavy. Would a short walk help, or would you rather keep talking?', 'private'],
  ] as const)('allows: %s (%s)', (text, route) => {
    expect(checkSensitive(text, route).ok).toBe(true);
  });
});
