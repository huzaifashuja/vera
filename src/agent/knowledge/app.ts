/**
 * How Vera works, in Lumi's voice: a short guide checked against the code (not guessed), for the
 * explain_vera tool. Every number comes from the code's own constants or the .env config, so the
 * guide changes when the app does. A few numbers live only in the native module (Kotlin); they are
 * in NATIVE below, and __tests__/app.test.ts reads the Kotlin source to check they still match.
 *
 * Voice: warm, plain, second person, 2 to 4 sentences, no em dashes, no emoji.
 */
import { AGENT_LIMITS } from '../types';
import { MIN_PASSWORD } from '../../auth/validate';
import { BREAK_IDS, BREAKS } from '../../breaks/catalog';
import { config } from '../../config';
import { breaks as breakStrings } from '../../i18n/breaks';
import { BRAINROT_LIMIT_MAX, BRAINROT_LIMIT_MIN } from '../../plan/brainrot';
import { IN_BED_DEFAULT_MIN, LIMIT_BOUNDS, LYING_DAY_DEFAULT_MIN, WINDDOWN_DEFAULT_MIN } from '../../plan/limits';
import { FREEZE_EVERY, MAX_FREEZES, MILESTONES, REPAIR_WINDOW_DAYS } from '../../streak/streakEngine';
import { hhmm, durationText } from '../tools/args';
import { SNOOZE_MINUTES } from '../tools/snooze';

/** Numbers that live in the Kotlin module; the test checks each against its source line. */
export const NATIVE = {
  /** FrameStash.MAX_AGE_MS: waiting screenshots are deleted after this many hours. */
  frameMaxAgeHours: 24,
  /** WellbeingWatch.SESSION_GAP_MS: a scrolling session ends after this many quiet minutes. */
  sessionGapMin: 10,
  /** LyingWindows: the night window for the lying-down check-in. */
  nightStart: '21:00',
  nightEnd: '06:00',
  /** The late-night check-in counts scrolling after this time. */
  lateNightFrom: '23:00',
} as const;

export const APP_TOPICS = [
  'tracking',
  'privacy',
  'labelling',
  'sorting',
  'brainrot_ai',
  'content_signals',
  'checkin_brainrot',
  'checkin_lying',
  'checkin_other',
  'limits',
  'plan',
  'streaks',
  'reminders',
  'breaks',
  'verse',
  'account',
  'lumi',
] as const;
export type AppTopic = (typeof APP_TOPICS)[number];

export type AppEntry = {
  id: AppTopic;
  title: string;
  topics: readonly AppTopic[];
  keywords: readonly string[];
  phrases: readonly string[];
  /** 2 to 4 sentences in Lumi's voice. */
  answer: string;
  /** Where in the app (screen or tab, then section). */
  where: string;
};

const listText = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const t = config.nudgeThresholds;
const n = config;

function sortingMoments(): string {
  const moments = ['when a check-in box opens', 'whenever you open Vera'];
  if (n.sortEveryVideos > 0) {
    moments.push(`as a short checkpoint once ${n.sortEveryVideos} videos are waiting (at most ${n.sortMaxPerDay} times a day)`);
  }
  if (n.sortNoticeMin > 0) moments.push(`after a session through a notification, if at least ${n.sortNoticeMin} are waiting`);
  return listText(moments);
}

const breakList = listText(BREAK_IDS.map((id) => `${breakStrings.names[id].title} (${BREAKS[id].minutes} min)`));
const quiet = `${hhmm(n.quietStartMin)} to ${hhmm(n.quietEndMin)}`;
const snoozeTimes = SNOOZE_MINUTES.map((m) => durationText(m));
const snooze = `${snoozeTimes.slice(0, -1).join(', ')} or ${snoozeTimes[snoozeTimes.length - 1]}`;

export const APP_GUIDE: readonly AppEntry[] = [
  {
    id: 'tracking',
    title: 'What Vera tracks',
    topics: ['tracking'],
    keywords: ['track', 'read', 'see', 'watch', 'accessibility', 'capture', 'apps', 'screen time', 'health connect', 'steps', 'pause', 'banking'],
    phrases: ['what does vera track', 'what does vera read', 'what can vera see', 'which apps', 'how does vera know', 'accessibility service', 'pause capture'],
    answer:
      'Vera only reads Instagram, YouTube and TikTok, through Android\'s accessibility service: the caption, on-screen text and a few screenshots of each short video. Other apps, like banking or messages, never reach it. Screen time comes from Android usage access, and steps, sleep, exercise and resting heart rate from Health Connect, only if you turn them on. Each app has its own switch, and you can pause everything.',
    where: 'Settings, Data sources; Settings, Capture and model',
  },
  {
    id: 'privacy',
    title: 'What stays on your phone',
    topics: ['privacy'],
    keywords: ['privacy', 'private', 'data', 'cloud', 'server', 'google', 'share', 'send', 'upload', 'safe', 'stored', 'firestore'],
    phrases: ['what stays on my phone', 'my data', 'who can see', 'is my data', 'what do you send', 'does google see', 'is it private', 'where is my data'],
    answer:
      'Captions, on-screen text and screenshots never leave your phone. To write your plan, only daily totals, like minutes and steps, and your setup answers go to the cloud, and your goals, settings, daily tasks and break history are saved to your account so they come back on a new phone. Plans are written with Gemini on its free tier, so Google may use what is sent there to improve its models.',
    where: 'Settings, Privacy',
  },
  {
    id: 'labelling',
    title: 'How videos are labelled',
    topics: ['labelling', 'brainrot_ai'],
    keywords: ['label', 'classify', 'sort', 'nano', 'gemini nano', 'model', 'rules', 'ai model', 'on device', 'how does vera know', 'skim'],
    phrases: ['how are videos labelled', 'how does vera label', 'use ai', 'uses ai', 'which ai', 'how does vera decide', 'gemini nano', 'on device model', 'how does it know'],
    answer: `Every video gets an instant label from keyword rules. If your phone has Gemini Nano, it then looks at the text and up to ${n.modelFrames} screenshots on the phone and refines the label; it never uses the cloud for videos. Videos you skim for under ${n.watchMinSeconds} second${n.watchMinSeconds === 1 ? '' : 's'} are counted but not looked at closely.`,
    where: 'Settings, Capture and model',
  },
  {
    id: 'sorting',
    title: 'When videos get sorted',
    topics: ['sorting', 'labelling'],
    keywords: ['sorting', 'sort', 'waiting', 'queued', 'checkpoint', 'see through', 'later', 'pending'],
    phrases: ['sorting screen', 'why is vera opening', 'why did vera open', 'videos waiting', 'see through screen', 'waiting for the model'],
    answer: `Gemini Nano can only work while Vera is on screen, so videos from other apps wait and keep their instant label until then. They get sorted ${sortingMoments()}. Waiting screenshots sit in Vera's private storage and are deleted once sorted, or after ${NATIVE.frameMaxAgeHours} hours.`,
    where: 'Settings, Capture and model',
  },
  {
    id: 'brainrot_ai',
    title: 'Brainrot and AI-made labels',
    topics: ['brainrot_ai'],
    keywords: ['brainrot', 'brain rot', 'ai made', 'ai generated', 'slop', 'what counts', 'meme', 'deepfake'],
    phrases: ['what is brainrot', 'what counts as brainrot', 'what does brainrot mean', 'ai made', 'ai generated', 'why is this brainrot'],
    answer:
      'In Vera, brainrot means low-effort, overstimulating clips made only to keep you scrolling, like random meme edits or split-screen gameplay. Tutorials, news, music, sport, comedy sketches and personal stories are not brainrot. AI-made videos are spotted from the apps\' own AI labels, watermarks and Gemini Nano, and they count toward brainrot too, each video only once.',
    where: 'Feed tab; Insights tab',
  },
  {
    id: 'content_signals',
    title: 'What your feed was made of',
    topics: ['content_signals'],
    keywords: ['ads', 'advert', 'clickbait', 'shopping', 'positive', 'negative', 'informational', 'signals', 'mood of my feed', 'sponsored'],
    phrases: ['what your feed was made of', 'how many ads', 'clickbait', 'shopping push', 'content signals', 'is my feed negative'],
    answer:
      'Besides brainrot, each video can be marked positive or negative, informational, an ad, clickbait, or a push to buy something. Keyword rules give a quick first guess and only ever say yes, and Gemini Nano refines it on the phone. You can see the mix on Insights under "What your feed was made of", and as chips on each video in Capture.',
    where: 'Insights tab, What your feed was made of; Capture screen',
  },
  {
    id: 'checkin_brainrot',
    title: 'The brainrot check-in',
    topics: ['checkin_brainrot', 'limits'],
    keywords: ['check in', 'checkin', 'box', 'popup', 'pop up', 'interrupt', 'brain break', 'brainrot box', 'keep watching'],
    phrases: ['brainrot check in', 'brainrot box', 'brainrot limit', 'why did a box', 'time for a brain break', 'why does vera interrupt', 'stop the box', 'turn off the box'],
    answer: `By default, after ${t.brainrot} minutes of brainrot or AI-made clips in one session, a box opens over the feed with Take a break, Talk to Lumi or Keep watching. Your plan can set that number between ${BRAINROT_LIMIT_MIN} and ${BRAINROT_LIMIT_MAX} minutes, and you can change it or switch the box off. A session ends after ${NATIVE.sessionGapMin} quiet minutes.`,
    where: 'Feed tab, Scrolling check-ins and Daily limits',
  },
  {
    id: 'checkin_lying',
    title: 'Lying-down check-ins',
    topics: ['checkin_lying'],
    keywords: ['lying', 'lying down', 'in bed', 'bed', 'night', 'posture', 'sit up', 'wind down', 'winddown', 'bedtime'],
    phrases: ['lying down', 'in bed check in', 'sit up', 'wind down', 'how does vera know im in bed', 'night check in'],
    answer: `Vera notices from the phone's motion sensor when you watch lying down, whatever the videos are. At night (${NATIVE.nightStart} to ${NATIVE.nightEnd}) a box opens after ${IN_BED_DEFAULT_MIN} minutes, once a night, and in the hour before your usual bedtime after ${WINDDOWN_DEFAULT_MIN} minutes if that hour starts before ${NATIVE.nightStart}. At other times, after ${LYING_DAY_DEFAULT_MIN} minutes I just suggest sitting up to stretch.`,
    where: 'Feed tab, Lying down',
  },
  {
    id: 'checkin_other',
    title: 'Other check-ins and snoozing',
    topics: ['checkin_other', 'checkin_brainrot'],
    keywords: ['notification', 'nudge', 'long session', 'late night', 'too many', 'annoying', 'snooze', 'quiet', 'turn off', 'mute'],
    phrases: ['too many check ins', 'snooze check ins', 'turn off check ins', 'long session', 'late night scrolling', 'stop nudging'],
    answer: `By default you get a note after ${t.long_session} minutes in one session, and after ${t.late_night} minutes of scrolling after ${NATIVE.lateNightFrom}. Scrolling notes are capped at ${n.nudgeMaxPerDay} a day, at least ${n.nudgeCooldownMin} minutes apart. You can switch each one off, or ask me to snooze them for ${snooze}.`,
    where: 'Feed tab, Scrolling check-ins',
  },
  {
    id: 'limits',
    title: 'Daily limits',
    topics: ['limits'],
    keywords: ['limit', 'limits', 'cap', 'videos per day', 'minutes per day', 'change', 'raise', 'lower', 'default'],
    phrases: ['daily limit', 'video limit', 'screen time limit', 'change my limit', 'where are my limits', 'who set my limit', 'why is my limit'],
    answer: `You start with ${n.reelDailyLimit} videos and ${n.screenTimeDailyLimit} minutes a day across the three apps, with a heads-up at ${n.reelWarnPercent} percent. Each day your plan can adjust them to your own numbers, from ${LIMIT_BOUNDS.daily_videos.min} to ${LIMIT_BOUNDS.daily_videos.max} videos and ${LIMIT_BOUNDS.daily_screen_minutes.min} to ${LIMIT_BOUNDS.daily_screen_minutes.max} minutes. Once you change a limit yourself it stays yours until you pick the plan's number again, and you can turn the daily ones off.`,
    where: 'Feed tab, Daily limits',
  },
  {
    id: 'plan',
    title: 'Your daily plan',
    topics: ['plan'],
    keywords: ['plan', 'tasks', 'actions', 'today', 'swap', 'who writes', 'gemini', 'ai plan', 'starter'],
    phrases: ['daily plan', 'how is my plan made', 'who writes my plan', 'where does my plan come from', 'swap a task', 'starter plan', 'offline'],
    answer:
      'Each day cloud Gemini writes a few small tasks for your goals from daily totals and your setup answers, never from what you watched. If there is no connection, Vera uses a built-in starter plan on the phone. Tasks get a little harder after you meet them and lighter after hard days, and you can ask me to swap one.',
    where: 'Today tab',
  },
  {
    id: 'streaks',
    title: 'Streaks, freezes and repair',
    topics: ['streaks'],
    keywords: ['streak', 'freeze', 'freezes', 'repair', 'missed', 'lost', 'broke', 'milestone', 'days in a row'],
    phrases: ['how do streaks work', 'how do freezes work', 'repair my streak', 'missed a day', 'lost my streak', 'get a freeze', 'streak rules'],
    answer: `A day counts when you finish at least one task. Every ${FREEZE_EVERY} days in a row earns a freeze (you can hold ${MAX_FREEZES}), and a missed day uses one by itself. With no freeze, your streak waits on hold for ${REPAIR_WINDOW_DAYS * 24} hours, and one finished task brings it back. Milestones are at ${listText(MILESTONES.map(String))} days.`,
    where: 'Today tab',
  },
  {
    id: 'reminders',
    title: 'Reminders and quiet hours',
    topics: ['reminders'],
    keywords: ['reminder', 'reminders', 'notification', 'quiet hours', 'night', 'time', 'at risk', 'how many notifications'],
    phrases: ['reminder time', 'quiet hours', 'change my reminder', 'streak at risk', 'when do reminders', 'stop notifications at night'],
    answer: `Your daily reminder follows the time you usually finish tasks, or ${hhmm(n.reminderDefaultMin)} to start, and you can set a fixed time. A streak at risk note can come around ${hhmm(n.atRiskMin)}. Nothing is sent in quiet hours (${quiet} by default), and at most ${n.maxRemindersPerDay} reminders a day.`,
    where: 'Settings, Reminders, Quiet hours and Notification types',
  },
  {
    id: 'breaks',
    title: 'Breaks',
    topics: ['breaks'],
    keywords: ['break', 'breaks', 'game', 'games', 'moss blocks', 'breathe', 'stretch', 'find lumi', 'play'],
    phrases: ['what breaks are there', 'which break', 'take a break', 'what games', 'break games'],
    answer: `There are four short breaks: ${breakList}. Vera suggests one from your session, the time of day and your past breaks, and each opens with how to play and the studies behind it. They are simply short breaks to reset after scrolling, with no claim to make you smarter.`,
    where: 'Breaks tab',
  },
  {
    id: 'verse',
    title: 'Daily Quran verse',
    topics: ['verse'],
    keywords: ['quran', 'verse', 'ayah', 'faith', 'muslim', 'islam', 'religion'],
    phrases: ['quran verse', 'daily verse', 'turn off the verse', 'turn on the verse'],
    answer:
      'For Muslim users who want it, Vera can show a short Quran verse in Arabic with an English translation, on Today, after Breathe and Stretch, and in the brainrot check-in. It is off unless you say yes, and you can change it any time. It is text only, and the verses you saw stay on your phone.',
    where: 'Settings, Daily Quran verse',
  },
  {
    id: 'account',
    title: 'Accounts, guests and deleting',
    topics: ['account', 'privacy'],
    keywords: ['account', 'guest', 'email', 'password', 'log out', 'logout', 'sign in', 'delete', 'new phone', 'erase'],
    phrases: ['delete my account', 'delete my data', 'guest mode', 'as a guest', 'without an account', 'save my progress', 'change password', 'log out', 'new phone', 'delete everything'],
    answer: `You can use Vera with an email and a password of at least ${MIN_PASSWORD} characters, or as a guest and add an email later to save your progress. Logging out clears this phone, and your account brings your goals and plans back. Delete account removes it for good, Delete everything wipes this phone, and Capture has Delete captured data for just the videos.`,
    where: 'Settings, Account and Delete everything; Capture screen, Captured data',
  },
  {
    id: 'lumi',
    title: 'About me, Lumi',
    topics: ['lumi', 'privacy'],
    keywords: ['lumi', 'remember', 'memory', 'forget', 'chat', 'conversation', 'who are you', 'what can you do', 'change things'],
    phrases: ['what do you remember', 'forget that', 'can you change', 'are you private', 'what can you do', 'is this chat private'],
    answer: `I can look at your numbers, your plan and your streak, and change your limits, reminders or tasks, but only after you tap Yes. Our chats and the up to ${AGENT_LIMITS.MAX_MEMORY} notes you ask me to remember are saved only on your phone. For questions about your numbers or plan, your message, recent chat and those notes go to cloud Gemini to answer; when you talk about how you feel, I answer on the phone only.`,
    where: 'Settings, What Lumi remembers',
  },
];

export const MAX_APP_RESULTS = 2;
