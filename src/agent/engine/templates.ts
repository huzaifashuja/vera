import { BREAKS } from '../../breaks/catalog';
import type { Entry, ToolCard, UserSnapshot } from '../types';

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

// ---------- crisis ----------

export function crisisReply(): Template {
  return {
    text:
      'I am really glad you told me. You deserve support right now. Please call your local emergency number, ' +
      'or a crisis line where you live, or reach out to someone you trust and tell them how you feel. ' +
      'I am here with you. If it helps, we can breathe together for a moment.',
    suggestions: [SUGGEST.breathe, 'Stay with me'],
    cards: [breatheCard('A slow breath while you reach out')],
  };
}

// ---------- private (Nano missing or failed) ----------

const PRIVATE_REPLIES = [
  'Thank you for telling me. Feelings like that are heavy, and you do not have to sort them out alone. Would a slow minute of breathing help right now?',
  'That sounds hard, and it makes sense that it is weighing on you. Be gentle with yourself today. A short walk or a few slow breaths can make the next hour a little lighter.',
  'I hear you. You are not doing anything wrong by feeling this way. If you want, we could take a small step together, like a breathing break or a few minutes outside.',
  'Thanks for sharing that with me. Some days are just heavier. One small kind thing for yourself counts, even a glass of water and a stretch.',
  'That is a lot to carry. You reached out, and that matters. Want to try two minutes of slow breathing with me, or talk about something small in your plan?',
  'I am glad you said it out loud. Nothing needs fixing this second. A short pause, a few slow breaths or a walk, can help you feel a bit more steady.',
] as const;

export function privateReply(r: number): Template {
  return {
    text: pick(PRIVATE_REPLIES, r),
    suggestions: [SUGGEST.breathe, SUGGEST.walk, SUGGEST.plan],
    cards: [breatheCard('A slow breath can ease a heavy moment')],
  };
}

export const PRIVATE_SUGGESTIONS = [SUGGEST.breathe, SUGGEST.walk, SUGGEST.plan];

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

function partOfDay(localTime: string): 'morning' | 'afternoon' | 'evening' {
  const h = Number(localTime.split(':')[0]);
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
        text: part ? `Good ${part}. I am Lumi. Ask me about your scrolling, your plan or your streak.` : 'Hi, I am Lumi. Ask me about your scrolling, your plan or your streak.',
        suggestions: [SUGGEST.usageToday, SUGGEST.plan, SUGGEST.streak],
      };
    }
  }
}
