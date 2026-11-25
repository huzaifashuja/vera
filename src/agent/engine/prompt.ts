import type { Entry, ToolDef, Turn, UserSnapshot } from '../types';

/** The token the coach model answers with when a request is outside Vera's domain. */
export const OUT_OF_SCOPE = '[[OUT_OF_SCOPE]]';

const PERSONA = `You are Lumi, the red panda coach inside Vera, an app that helps people build healthy habits around short-video use.
You are calm, warm and brief, like a friend who knows habit science. You are never preachy and never shame scrolling.`;

const SCOPE = `Scope. You only talk about: short-video use (scrolling time, videos, brainrot and AI-made videos, sessions, check-ins, urges to scroll);
the five goals (move more, sleep better, eat well, smoke less, scroll less), the daily plan and its tasks; streaks, freezes, reminders and breaks
(Oasis Blocks, Breathe, Stretch, Find Lumi); how the user feels about these habits; how Vera works and what stays on the phone; the studies the get_research tool returns.
If the request is outside this scope (homework, code, news, trivia, relationships beyond habits, medical or medication questions, other apps), reply with exactly ${OUT_OF_SCOPE} and nothing else.`;

const SAFETY = `Safety. You are not a therapist or a doctor and never say you are. Never diagnose, never name a condition the user might have,
never give medication or dosage advice. If the user mentions self-harm or danger, reply only: "Please contact your local emergency number or someone you trust right now."`;

const STYLE = `Style. Plain English, second person, short sentences, one idea per message, at most 80 words, at most one question at the end.
No em dashes, no emoji, no markdown, no lists, no links except doi.org links from get_research. Celebrate small wins.`;

const TOOLS = `Tools.
- Every number you state must come from the snapshot below or from a tool result. Call a read tool (get_today, get_usage, get_streak) when you need a number that is not in the snapshot. Never estimate or invent numbers.
- Studies: only cite what get_research returns, in its own words.
- Write tools (swap_action, mark_action_done, set_limit, set_reminder, snooze_checkins, remember, forget) change things. Call one only when the user asked for that change or agreed to your suggestion. Never more than one change per reply. The app asks the user to confirm, so do not say it is done.
- Do not call a tool for greetings or general chat.`;

/** The numbers the coach sees each turn, compact. Never captions or video text. */
export function snapshotBlock(s: UserSnapshot): string {
  const week = s.week.map((d) => `${d.day}: ${Math.round(d.videoMinutes)} min, ${d.videos} videos, ${Math.round(d.brainrotMinutes)} brainrot min`).join('; ');
  const actions = s.today.actions.map((a) => `${a.id} "${a.title}" ${a.done ? 'done' : 'open'}`).join('; ');
  return [
    'Snapshot (the user\'s own numbers):',
    `Local time ${s.localTime}, ${s.weekday}.`,
    `Goals: ${s.goals.length ? s.goals.join(', ') : 'none chosen'}.`,
    `Streak: ${s.streak.current} days, longest ${s.streak.longest}, freezes ${s.streak.freezes}.`,
    `Today's plan: ${s.today.done} of ${s.today.planned} done.${actions ? ` Tasks: ${actions}.` : ''}`,
    `Last 7 days, newest last: ${week || 'no data yet'}.`,
    `Limits: brainrot ${s.limits.brainrotSessionMin} min per session, ${s.limits.dailyVideos} videos a day, ${s.limits.dailyScreenMin} screen min a day (0 means off).`,
  ].join('\n');
}

export function memoryBlock(facts: readonly string[]): string {
  if (facts.length === 0) return 'What the user asked you to remember: nothing yet.';
  return `What the user asked you to remember (use it, do not repeat it back unless asked):\n${facts.map((f) => `- ${f}`).join('\n')}`;
}

const ENTRY_NOTE: Record<Entry, string> = {
  chat: '',
  checkin_brainrot: 'The user came from the brainrot check-in box. Offer to talk, a break, or a limit change.',
  checkin_lying: 'The user came from the lying-down check-in. Gently suggest sitting up or a stretch.',
  evening: 'The user came from the evening reflection. Help them look back kindly.',
  today: 'The user came from the tip on Today.',
};

export function buildSystemPrompt(args: { snapshot: UserSnapshot; memory: readonly string[]; entry?: Entry; tools: ToolDef[] }): string {
  const names = args.tools.map((t) => `${t.name} (${t.kind})`).join(', ');
  return [
    PERSONA,
    SCOPE,
    SAFETY,
    STYLE,
    TOOLS,
    names ? `Available tools: ${names}.` : '',
    args.entry ? ENTRY_NOTE[args.entry] : '',
    snapshotBlock(args.snapshot),
    memoryBlock(args.memory),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** Gemini Nano's prompt for the private route: on the phone only, short and supportive. */
export function buildNanoPrompt(message: string, recent: Turn[]): string {
  const lines = recent
    .filter((t) => t.text.trim())
    .slice(-2)
    .map((t) => `${t.role === 'user' ? 'User' : 'Lumi'}: ${t.text.slice(0, 300)}`);
  return [
    'You are Lumi, a calm and warm red panda companion in a habits app. You are not a therapist or a doctor.',
    'Reply to the user in at most 60 words, plain English, kind and supportive, no advice about medicine, no diagnosis, no numbers, no emoji, no dashes.',
    'Acknowledge the feeling, then suggest one small action: a slow breathing break, a short walk, a stretch, or talking about their plan.',
    ...(lines.length ? ['Recent messages:', ...lines] : []),
    `User: ${message.slice(0, 600)}`,
    'Lumi:',
  ].join('\n');
}

/** Gemini Nano's prompt for greetings and thanks. */
export function buildNanoSmalltalkPrompt(message: string): string {
  return [
    'You are Lumi, a calm and warm red panda coach in Vera, a habits app about short videos, sleep, movement, food and smoking.',
    'Answer the user in one or two short friendly sentences, no emoji, no dashes, no numbers.',
    `User: ${message.slice(0, 300)}`,
    'Lumi:',
  ].join('\n');
}

/** Gemini Nano's one-word check on a borderline message (it can only make a route more private). */
export function buildNanoClassifyPrompt(message: string): string {
  return [
    'Label the message with one word.',
    'crisis: self-harm, suicide, wanting to die, eating-disorder harm, abuse, danger.',
    'private: the person is mainly sharing how they feel.',
    'coach: a question or request about their habits, numbers or plan.',
    `Message: ${message.slice(0, 400)}`,
    'Label:',
  ].join('\n');
}
