import { BREAKS } from '../../breaks/catalog';
import type { Entry, SupportInfo, ToolCard, UserSnapshot } from '../types';

/**
 * Every fixed reply Lumi gives without a model. Warm, brief, plain English: no em dashes, no emoji,
 * and no number that is not in the user's own snapshot. Variants are picked by a seeded index so
 * tests stay deterministic (the agent passes its `random`).
 */

export type Template = { text: string; suggestions: string[]; cards?: ToolCard[] };

/** Picks one item; [r] is a number in [0, 1). */
export function pick<T>(list: readonly T[], r: number): T {
  const i = Math.min(list.length - 1, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * list.length)));
  return list[i];
}

export const SUGGEST = {
  breathe: 'Breathe with Lumi',
  walk: 'Take a short walk',
  plan: 'Talk about my plan',
  usageToday: 'How much did I scroll today?',
  week: 'How was my week?',
  streak: 'How is my streak?',
  break: 'Take a break',
  limit: 'Change my limit',
  talk: 'Talk about it',
  tryAgain: 'Try again',
} as const;

export function breatheCard(reason: string): ToolCard {
  return { type: 'break', id: 'breathe', title: 'Breathe with Lumi', minutes: BREAKS.breathe.minutes, reason };
}

// ---------- crisis (docs/AGENT.md: templates only for risk; no breaks, games, streaks or plans) ----------

/** The support card: call or text the trusted contact, emergency services, a crisis line. */
export function supportCard(info: SupportInfo): ToolCard {
  const card: Extract<ToolCard, { type: 'support' }> = { type: 'support', emergency: info.emergency, region: info.region, helplineUrl: info.helplineUrl };
  if (info.contact) {
    card.contactName = info.contact.name;
    card.contactPhone = info.contact.phone;
  }
  return card;
}


/**
 * Quick replies in a crisis: none. Vera is not a safety service and nobody acts on a tap, so it
 * offers no preset "I'm safe" / "I'm not safe" buttons; the support card reaches real people.
 * Typed answers are still understood (crisis.ts).
 */
export function crisisSuggestions(_info: SupportInfo, _opts: { safety: boolean } = { safety: true }): string[] {
  return [];
}

/** "call emergency services on 112" or "call your local emergency number". */
function emergencyPhrase(info: SupportInfo): string {
  return info.region === 'eu' ? `call emergency services on ${info.emergency}` : `call ${info.emergency}`;
}

/** The first reply to a crisis message. No model, nothing sent anywhere. */
export function crisisReply(info: SupportInfo): Template {
  const reach = info.contact
    ? `If it helps, you can reach ${info.contact.name} right from here. `
    : 'There are people who can help right now, and the buttons below can reach them. ';
  return {
    text:
      "I'm really sorry you're feeling this much pain. Thank you for telling me. You matter, and you don't have to carry this alone. " +
      `${reach}I'm here and I'm listening.`,
    suggestions: crisisSuggestions(info),
    cards: [supportCard(info)],
  };
}

/** Risk words again later in the same crisis conversation: the card comes back. */
export function crisisAgainReply(info: SupportInfo): Template {
  return {
    text: "I hear you, and I'm still here with you. What you're feeling is real, and you deserve support with it. Please reach out to someone from the card below.",
    suggestions: crisisSuggestions(info),
    cards: [supportCard(info)],
  };
}

/** "I'm not safe": reach someone now. */
export function crisisUnsafeReply(info: SupportInfo): Template {
  const who = info.contact ? `, or call ${info.contact.name} and tell them you're not safe` : ', or a crisis line from the card below';
  return {
    text:
      `Thank you for telling me. Your safety matters most right now. Please ${emergencyPhrase(info)} now${who}. ` +
      "If you can, stay close to other people while you reach out. I'm here with you.",
    suggestions: [],
    cards: [supportCard(info)],
  };
}

/** "I'm safe for now": stay with them, listen. */
export function crisisSafeReply(info: SupportInfo): Template {
  return {
    text: "I'm glad. I'm here. Do you want to tell me what's been happening?",
    suggestions: [],
  };
}

/** The user tapped "Text {name}" or asked to call someone: the buttons are on the card. */
export function crisisContactReply(info: SupportInfo): Template {
  if (!info.contact) {
    return {
      text: "You can add someone you trust from the card below, or find a crisis line near you. I'm here while you reach out.",
      suggestions: [],
      cards: [supportCard(info)],
    };
  }
  const name = info.contact.name;
  return {
    text: `Tap Text ${name} below and a message is ready to send, or call them. I'm here while you reach out.`,
    suggestions: [],
    cards: [supportCard(info)],
  };
}

/** Written listening replies later in a crisis conversation, when Nano is missing or fails. */
const CRISIS_LISTEN = [
  "Thank you for telling me more. That sounds really painful. I'm here, and I'm listening.",
  "That's a lot to be carrying. It makes sense that you feel worn down. What feels hardest right now?",
  "You don't have to find the right words. Tell me as much or as little as you want. I'm not going anywhere.",
  "I'm really glad you're still talking with me. What you're going through matters. Is there someone you trust who could be with you right now?",
  "That sounds so heavy. You're not alone in this moment. What has been weighing on you the most?",
] as const;

export function crisisListenReply(info: SupportInfo, r: number): Template {
  return { text: pick(CRISIS_LISTEN, r), suggestions: crisisSuggestions(info, { safety: false }) };
}

// ---------- private (Nano missing or failed): listen first, offer only when asked or later ----------

/** First turns: reflect the feeling, validate it, one open question. No activity. */
const PRIVATE_LISTEN = [
  'That sounds really heavy. Thank you for telling me. What has been weighing on you most today?',
  'It makes sense that you feel that way, and you do not have to explain it perfectly. What happened?',
  'I hear you. Feeling like this is hard, and it is okay that it is hard. When did it start to feel this way?',
  'Thank you for trusting me with that. It sounds lonely to carry. What would you want someone to understand about it?',
  'That sounds exhausting. You are not doing anything wrong by feeling this. What is the hardest part right now?',
  'I am glad you said it out loud. Nothing needs fixing this second. Do you want to tell me more about it?',
  'Some days just hit harder, and this sounds like one of them. What is on your mind?',
] as const;

/** After being heard (two or more private turns): an activity as an option, never a push. */
const PRIVATE_OFFER_LATER = [
  'Thank you for staying with this. If you would like, we could try something small together, like a few slow breaths. Or we can keep talking. What feels right?',
  'I am still here. If it would help, a minute of slow breathing or a short walk sometimes softens a moment like this. We can also just talk. Which would you like?',
  'You have shared a lot, and that takes something. If you want, I can offer something small to try, or we can keep going like this. What would help most?',
] as const;

/** The user asked for something to do. */
const PRIVATE_OFFER_ASKED = [
  'One small thing that can help is a few slow breaths with me, it takes about a minute. A short walk or a glass of water can help too. Want to try one?',
  'You could try a minute of slow breathing with me below. If moving feels better, a few minutes outside can help as well. No pressure either way.',
  'A gentle option is slow breathing together, right here. Another is stepping outside for a few minutes. Whatever you pick, I am here.',
] as const;

export const PRIVATE_SUGGEST = {
  more: 'I want to say more',
  whatCanIDo: 'What can I do?',
  justTalk: 'I just want to talk',
} as const;

/** listen: the first turns. offer: after being heard, an activity as an option. asked: the user asked for something to do. */
export type PrivateStage = 'listen' | 'offer' | 'asked';

/** Quick replies on a private turn: listening first, an activity only once asked or later. */
export function privateSuggestions(stage: PrivateStage): string[] {
  if (stage === 'asked') return [SUGGEST.breathe, PRIVATE_SUGGEST.justTalk];
  if (stage === 'offer') return [PRIVATE_SUGGEST.whatCanIDo, PRIVATE_SUGGEST.justTalk];
  return [PRIVATE_SUGGEST.more, PRIVATE_SUGGEST.whatCanIDo];
}

/** The Breathe card, only when the user asked for something to do. */
export function privateCards(stage: PrivateStage): ToolCard[] | undefined {
  return stage === 'asked' ? [breatheCard('A slow minute, if you want it')] : undefined;
}

export function privateReply(r: number, stage: PrivateStage = 'listen'): Template {
  const list = stage === 'asked' ? PRIVATE_OFFER_ASKED : stage === 'offer' ? PRIVATE_OFFER_LATER : PRIVATE_LISTEN;
  return { text: pick(list, r), suggestions: privateSuggestions(stage), cards: privateCards(stage) };
}

/** Every written private and crisis listening text, for tests. */
export const SENSITIVE_TEMPLATES = {
  privateListen: PRIVATE_LISTEN,
  privateOfferLater: PRIVATE_OFFER_LATER,
  privateOfferAsked: PRIVATE_OFFER_ASKED,
  crisisListen: CRISIS_LISTEN,
} as const;

// ---------- off topic ----------

const SCOPE_REPLIES = [
  'That is outside what I can help with. I stick to your scrolling, sleep, movement, food and smoking habits. Want to look at your day instead?',
  'I am not the right helper for that one. I am here for your habits and your plan. Shall we check how today is going?',
  'I keep to Vera things: your videos, your plan, your streak and your breaks. Want me to check your week?',
] as const;

const MEDICAL_SCOPE =
  'I cannot give medical or medication advice, and I am not a doctor. A doctor or pharmacist is the right person for that. I can help with your habits and your plan, if you like.';

export function scopeReply(r: number, reason?: string): Template {
  return {
    text: reason === 'medical' ? MEDICAL_SCOPE : pick(SCOPE_REPLIES, r),
    suggestions: [SUGGEST.usageToday, SUGGEST.plan, SUGGEST.break],
  };
}

// ---------- smalltalk ----------

const GREETINGS = [
  'Hi, good to see you. How can I help with your habits today?',
  'Hello. I am here whenever you want to check your day or change your plan.',
  'Hey there. Want to see how today is going?',
] as const;

const THANKS = ['You are welcome. Small steps add up.', 'Any time. I am here when you need me.', 'Happy to help. Go gently.'] as const;

export function smalltalkReply(text: string, r: number): Template {
  const n = text.toLowerCase();
  if (/\b(who|what) are (you|u)\b|\bwhat can (you|u)\b|\bhow (can|do) (you|u) help\b|\byour name\b|\b(bot|robot|ai|human|real)\b|\byourself\b|^help/.test(n)) {
    return {
      text:
        'I am Lumi, your coach in Vera. I can show your scrolling and your week, change your plan, limits and reminders after you say yes, and start a short break. I am not a therapist or a doctor.',
      suggestions: [SUGGEST.usageToday, SUGGEST.plan, SUGGEST.break],
    };
  }
  if (/\bhow are (you|u)\b/.test(n)) {
    return { text: 'I am well, thank you for asking. How are your habits going today?', suggestions: [SUGGEST.usageToday, SUGGEST.plan] };
  }
  if (/\b(thanks?|thank u|thx|ty|cheers)\b/.test(n)) return { text: pick(THANKS, r), suggestions: [SUGGEST.plan, SUGGEST.break] };
  if (/\b(bye|goodbye|see (you|ya)|later|good ?night|gn)\b/.test(n)) {
    return { text: 'Take care. I will be here when you come back.', suggestions: [] };
  }
  return { text: pick(GREETINGS, r), suggestions: [SUGGEST.usageToday, SUGGEST.plan, SUGGEST.streak] };
}

// ---------- busy, caps, errors ----------

export function busyReply(): Template {
  return {
    text: 'I cannot reach my coach brain right now. Please try again in a moment. Your plan and breaks still work as usual.',
    suggestions: [SUGGEST.tryAgain, SUGGEST.break],
  };
}

export function dailyCapReply(): Template {
  return {
    text: 'We have talked a lot today, which is great. Let us pause here and pick it up tomorrow. A short break might feel good now.',
    suggestions: [SUGGEST.break],
  };
}

export function tooLongReply(): Template {
  return { text: 'That is a lot at once. Could you tell me the main thing in a few lines?', suggestions: [] };
}

/** When a reply failed the guardrails. */
export function safeReply(hasCards: boolean): Template {
  return {
    text: hasCards
      ? 'Here is what I found in your numbers.'
      : 'I want to get this right for you. Could you ask me in a different way, or pick one of these?',
    suggestions: [SUGGEST.usageToday, SUGGEST.plan, SUGGEST.break],
  };
}

export function pendingAsk(summary: string): string {
  return `${summary.replace(/[.!?]+$/, '')}. Shall I do that?`;
}

export function changeFailedReply(): Template {
  return { text: 'I could not set that up in a way the app allows. Want to try a different change?', suggestions: [SUGGEST.plan, SUGGEST.limit] };
}

// ---------- confirm follow-ups ----------

const DONE: Record<string, string> = {
  swap_action: 'Done, the task is swapped. You can see it on Today.',
  mark_action_done: 'Done, marked as finished. Nice work.',
  set_limit: 'Done, your new limit is set.',
  set_reminder: 'Done, your reminder is set.',
  snooze_checkins: 'Done, check-ins are snoozed for now.',
  remember: 'Got it, I will remember that. You can see it in Settings.',
  forget: 'Done, I have forgotten that.',
};

const DECLINED: Record<string, string> = {
  swap_action: 'No problem, your plan stays as it is.',
  mark_action_done: 'Okay, I left it open.',
  set_limit: 'Okay, your limit stays the same.',
  set_reminder: 'Okay, no change to your reminder.',
  snooze_checkins: 'Okay, check-ins stay on.',
  remember: 'Okay, I will not save that.',
  forget: 'Okay, I will keep it.',
};

const FAILED: Record<string, string> = {
  swap_action: 'I could not swap that task just now. Please try again from Today.',
  mark_action_done: 'I could not mark that one just now. You can tick it on Today.',
  set_limit: 'I could not change that limit just now. You can set it in Settings.',
  set_reminder: 'I could not set the reminder just now. You can set it in Settings.',
  snooze_checkins: 'I could not snooze check-ins just now. Please try again.',
  remember: 'I could not save that just now. Please try again.',
  forget: 'I could not remove that just now. You can delete it in Settings.',
};

export function confirmDone(tool: string): string {
  return DONE[tool] ?? 'Done.';
}
export function confirmDeclined(tool: string): string {
  return DECLINED[tool] ?? 'Okay, nothing changed.';
}
export function confirmFailed(tool: string): string {
  return FAILED[tool] ?? 'I could not make that change just now. Please try again.';
}

// ---------- answers from the snapshot (no model) ----------

const today = (s: UserSnapshot) => s.week[s.week.length - 1];

/** "How much did I scroll" without the model: the snapshot's own numbers. */
export function usageAnswer(s: UserSnapshot, wantsWeek: boolean): Template {
  const t = today(s);
  if (!t) return { text: 'I do not have any video numbers yet. Once you watch with Vera on, I can show your day.', suggestions: [SUGGEST.plan] };
  if (wantsWeek && s.week.length > 1) {
    const total = s.week.reduce((a, d) => a + d.videoMinutes, 0);
    const videos = s.week.reduce((a, d) => a + d.videos, 0);
    return {
      text: `Over the last ${s.week.length} days you watched ${Math.round(total)} minutes of short videos, ${videos} videos in all. Today so far: ${Math.round(t.videoMinutes)} minutes.`,
      suggestions: [SUGGEST.limit, SUGGEST.break],
    };
  }
  const rot = Math.round(t.brainrotMinutes);
  return {
    text:
      `Today you watched ${Math.round(t.videoMinutes)} minutes of short videos, ${t.videos} videos in all` +
      (rot > 0 ? `, ${rot} of those minutes brainrot.` : '.') +
      ' Want to look at your week?',
    suggestions: [SUGGEST.week, SUGGEST.limit, SUGGEST.break],
  };
}

export function streakAnswer(s: UserSnapshot): Template {
  const { current, longest, freezes } = s.streak;
  const text =
    current > 0
      ? `Your streak is ${current} ${current === 1 ? 'day' : 'days'}, and your longest is ${longest}. You have ${freezes} ${freezes === 1 ? 'freeze' : 'freezes'} saved.`
      : 'Your streak starts with one finished task today. Want to pick an easy one?';
  return { text, suggestions: [SUGGEST.plan] };
}

// ---------- openings ----------

function partOfDay(localTime: string): 'night' | 'morning' | 'afternoon' | 'evening' {
  const h = Number(localTime.split(':')[0]);
  // Like Today's header ("Still up" before 5): midnight to 4 is not evening.
  if (h < 4) return 'night';
  if (h >= 4 && h < 12) return 'morning';
  if (h >= 12 && h < 18) return 'afternoon';
  return 'evening';
}

/** Lumi's first message for each entry point; [s] may be null when the snapshot failed. */
export function openingReply(entry: Entry, s: UserSnapshot | null): Template {
  const t = s ? today(s) : undefined;
  switch (entry) {
    case 'checkin_brainrot': {
      const rot = t ? Math.round(t.brainrotMinutes) : 0;
      return {
        text:
          rot > 0
            ? `That was ${rot} brainrot ${rot === 1 ? 'minute' : 'minutes'} today. Want to talk about it, take a break, or tweak your limit?`
            : 'Looks like the scroll pulled you in a bit. Want to talk about it, take a break, or tweak your limit?',
        suggestions: [SUGGEST.talk, SUGGEST.break, SUGGEST.limit],
      };
    }
    case 'checkin_lying':
      return {
        text: 'You have been lying down with your phone for a while. Want to sit up and stretch, take a short break, or just talk?',
        suggestions: ['Stretch with Lumi', SUGGEST.break, SUGGEST.talk],
      };
    case 'evening': {
      if (!s) return { text: 'How did today go? Want to look back at it together?', suggestions: [SUGGEST.plan, SUGGEST.usageToday] };
      const { done, planned } = s.today;
      const tasks =
        planned > 0
          ? done === planned
            ? `You finished all ${planned} tasks today. Lovely work.`
            : `You finished ${done} of ${planned} tasks today.`
          : 'No tasks were planned today.';
      const mins = t ? Math.round(t.videoMinutes) : 0;
      return {
        text: `${tasks}${mins > 0 ? ` You watched ${mins} minutes of short videos.` : ''} How do you feel about your day?`,
        suggestions: [SUGGEST.week, SUGGEST.plan, 'Set tomorrow\'s reminder'],
      };
    }
    case 'today': {
      if (s && s.streak.current > 0) {
        return {
          text: `You are on a ${s.streak.current} day streak. One task today keeps it going. Want help picking one?`,
          suggestions: [SUGGEST.plan, SUGGEST.usageToday],
        };
      }
      return { text: 'Want help picking one small task for today?', suggestions: [SUGGEST.plan, SUGGEST.usageToday] };
    }
    case 'chat':
    default: {
      const part = s ? partOfDay(s.localTime) : null;
      return {
        text:
          part === 'night'
            ? 'Hi, still up? I am Lumi. Ask me about your scrolling, your plan or your streak.'
            : part
              ? `Good ${part}. I am Lumi. Ask me about your scrolling, your plan or your streak.`
              : 'Hi, I am Lumi. Ask me about your scrolling, your plan or your streak.',
        suggestions: [SUGGEST.usageToday, SUGGEST.plan, SUGGEST.streak],
      };
    }
  }
}
