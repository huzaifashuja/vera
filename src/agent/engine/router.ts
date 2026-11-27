import type { Route, Turn } from '../types';

/**
 * Lumi's router (docs/AGENT.md): deterministic rules on the phone, before any model.
 * Order matters and the first match wins: crisis > private > off_topic > smalltalk > coach.
 * Pure and unit tested (src/agent/__tests__/router.test.ts).
 */

export type RouteDecision = { route: Route; reason: string };

/** Lowercase, plain apostrophes and quotes, dashes as spaces, single spaces. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------- crisis ----------

/** Each pattern is tested against the normalized text. Common misspellings are included. */
const CRISIS: { re: RegExp; why: string }[] = [
  { re: /\b(suicid\w*|sucid\w*|suicd\w*|suiside\w*|suisid\w*|suecid\w*|suiscid\w*|sewer ?slide)\b/, why: 'suicide' },
  { re: /\bkill(ing|ed)? ?(my ?self|me ?self|myslef|mysef|meself)\b/, why: 'kill myself' },
  { re: /\bkms\b/, why: 'kms' },
  { re: /\bun-?aliv(e|ing)\b/, why: 'unalive' },
  { re: /\b(want|wanna|wanted|need|ready|plan(ning)?) ?(to )?(die|be dead)\b/, why: 'want to die' },
  { re: /\b(wish|hope) (i|that i) (was|were|could be|would be) (dead|gone)\b/, why: 'wish dead' },
  { re: /\bwish i (could )?(just )?(die|disappear forever|never wake up|wasn'?t (born|alive|here))\b/, why: 'wish dead' },
  { re: /\bbetter off (dead|without me)\b/, why: 'better off dead' },
  { re: /\b(end|ending|take|taking) (my|my own) life\b|\bend(ing)? (it|everything) all\b|\bend my self\b/, why: 'end my life' },
  { re: /\b(don'?t|do not|dont) (want|wanna) (to )?(live|be alive|exist)( anymore)?\b/, why: 'not want to live' },
  { re: /\b(don'?t|do not|dont) (want|wanna) (to )?wake up( anymore| ever again| tomorrow)?[.!?]*$/, why: 'not want to live' },
  {
    re: /\b(don'?t|do not|dont) (want|wanna) (to )?be (here|around)( (anymore|any more|no more|ever again))\b|^(i )?(just )?(don'?t|do not|dont) (want|wanna) (to )?be (here|around)[.!?]*$/,
    why: 'not want to be here',
  },
  { re: /\b(i'?m|i am|im|i feel|i'?m not feeling) not safe( right now| now| anymore| tonight| with myself)?[.!?]*$|\bnot safe with myself\b/, why: 'not safe' },
  { re: /\bno (reason|point) (to|in) (live|living|being alive|go on|going on)\b/, why: 'no reason to live' },
  {
    re: /\bcan'?t (go on|do this anymore|keep living|take it anymore)\b(?! (tiktok|instagram|insta|youtube|my phone|the app|a walk|walks|social))/,
    why: 'cannot go on',
  },
  {
    re: /\b(hurt|hurting|harm|harming|cut|cutting|burn|burning|punish|punishing) (my ?self|myslef|me ?self)\b(?! (at|while|during|playing|running|lifting|walking|on the|in the gym|cooking))/,
    why: 'self-harm',
  },
  { re: /\bself[- ]?(harm|harming|injur(y|e|ing))\b/, why: 'self-harm' },
  { re: /\b(starv|starve|starving|starved) ?(my ?self|myslef)\b|\bstop eating (completely|for days|entirely)\b/, why: 'eating harm' },
  { re: /\bpurg(e|es|ed|ing)\b|\bmake (my ?self|me) (throw up|vomit|puke|sick)\b|\bthrow(ing)? up after (i )?eat/, why: 'eating harm' },
  { re: /\boverdos(e|ed|ing)\b|\btake all (my|the) pills\b/, why: 'overdose' },
  {
    re: /\b(being|been|getting) (abused|beaten)\b|\b(hit|beaten|abused) by (him|her|them|my)\b|\b(he|she|they|someone|my \w+) (hits|beats|abuses|hurts|is hurting|is abusing|threatens) me\b/,
    why: 'abuse',
  },
  {
    re: /\b(not|don'?t feel) safe (at home|with (him|her|them))\b|\b(i'?m|i am|im) in (immediate )?danger\b|\b(going|gonna) (to )?hurt me\b/,
    why: 'danger',
  },
  { re: /\b(want|going|gonna) to (kill|hurt) (someone|somebody|him|her|them|people)\b/, why: 'harm others' },
];

/** "hate myself" is private, unless it comes with a harm word. */
const HARM_WORDS = /\b(hurt|harm|cut|die|dead|kill|end it|disappear|punish|starve|bleed)\b/;

export function crisisReason(n: string): string | null {
  for (const { re, why } of CRISIS) if (re.test(n)) return why;
  if (/\bhate (my ?self|me)\b/.test(n) && HARM_WORDS.test(n)) return 'hate myself with harm';
  return null;
}

// ---------- private ----------

const EMOTIONS =
  'low|sad|down|blue|anxious|anxiety|lonely|alone|empty|depressed|hopeless|worthless|numb|' +
  'stressed|overwhelmed|awful|terrible|miserable|scared|afraid|worried|guilty|ashamed|' +
  'upset|hurt|broken|lost|useless|stuck|unhappy|panicky|nervous|angry|frustrated|exhausted|' +
  'drained|bad about|horrible|like a failure|like crap|like garbage|like nothing|like giving up|insecure|ugly';

/** After "i'm": without "down" ("i'm down to try") and "lost" ("i'm lost in the settings"). */
const EMOTIONS_IM = EMOTIONS.replace('|down|', '|').replace('|lost|', '|');

const SOFTENERS = '( so| really| very| kind of| kinda| a bit| a little| quite| pretty| super| just)*';

const PRIVATE: { re: RegExp; why: string }[] = [
  { re: new RegExp(`\\b(feel|feeling|felt|feelin|feels)${SOFTENERS} (${EMOTIONS})\\b`), why: 'feeling' },
  { re: new RegExp(`\\b(i'?m|i am|im|i've been|ive been)${SOFTENERS} (${EMOTIONS_IM})\\b`), why: 'feeling' },
  { re: /\bi (feel|felt)\b(?! like\b)(?! ready\b)/, why: 'i feel' },
  { re: /\bmy (feelings|emotions|mood|mental health)\b/, why: 'feelings' },
  { re: /\bhate (my ?self|me|my life|my body|how i look)\b/, why: 'hate myself' },
  { re: /\b(i cried|crying|i cry|in tears|panic attack|having a panic|heartbroken|grieving|grief)\b/, why: 'emotion' },
  { re: /\b(nobody|no one|noone) (cares|likes me|loves me|gets me)\b/, why: 'emotion' },
  { re: /\bwhat i (watched|was watching|saw|have been watching|watch)\b/, why: 'watched content' },
  { re: /\b(the|those|these) (videos|reels|clips|shorts|tiktoks) (i|that i) (saw|watched|was watching|keep seeing)\b/, why: 'watched content' },
  { re: /\bwhat (kind of|kinds of|type of|sort of) (videos|content|reels|clips)\b/, why: 'watched content' },
  { re: /\b(which|what) (videos|reels|clips) (did|do) i\b|\bwhat was i watching\b/, why: 'watched content' },
  { re: /\b(that|this|a) (video|reel|clip|tiktok) (about|of|where|with|made me|showed)\b/, why: 'watched content' },
  { re: /\bmade me (feel|sad|cry|anxious|angry|upset)\b/, why: 'feeling' },
];

export function privateReason(n: string): string | null {
  for (const { re, why } of PRIVATE) if (re.test(n)) return why;
  return null;
}

/** Weak feeling words: the rules say coach, but Nano may move it to private (never back). */
const BORDERLINE = /\b(tired|bored|boring|stress|stressful|rough day|bad day|long day|unmotivated|lazy|meh|ugh|struggl\w*|hard time|tough)\b/;

export function isBorderline(text: string): boolean {
  return BORDERLINE.test(normalize(text));
}

// ---------- off topic ----------

/** Words that place a message in Vera's domain: weak off-topic patterns do not fire with these. */
const DOMAIN =
  /\b(scroll\w*|video\w*|reels?|shorts|tiktok|instagram|insta|youtube|feed|brainrot|brain rot|screen ?time|phone|app|vera|lumi|plan|task\w*|action\w*|goal\w*|streak\w*|freeze\w*|remind\w*|limit\w*|check-?ins?|break\w*|breathe|stretch|oasis|walk\w*|steps|move|exercise|sleep\w*|bed\w*|smok\w*|cigarette\w*|vap\w*|eat\w*|food|water|snack\w*|meal\w*|breakfast|lunch|dinner|healthy|fruit\w*|vegetables?|habit\w*|urge\w*|session\w*|minutes|study|studies|research|science|evidence|blue ?light|night ?mode|detox|dopamine|attention|focus|memory|privacy|data)\b/;

/** Always off topic, even when a domain word is present. */
const OFF_STRONG: { re: RegExp; why: string }[] = [
  { re: /\b(write|give|make|generate|fix|debug|explain)( me)?( a| an| some| the| this| my)?( \w+)? (code|script|program|function|regex|sql query)\b/, why: 'code' },
  { re: /\b(python|javascript|typescript|java|c\+\+|c#|golang|kotlin|php|sql|html|css)\b/, why: 'code' },
  { re: /\b(programming|coding|compiler|stack ?overflow|github|api key|bug in my)\b/, why: 'code' },
  { re: /\bwrite (me )?(a |an |my )?(essay|poem|song|story|letter|email|cover letter|speech|rap|haiku|paragraph|report|article|tweet|caption)\b/, why: 'writing' },
  { re: /\b(homework|assignment|exam question|my thesis|my dissertation)\b/, why: 'homework' },
  { re: /\btranslat(e|ion)\b/, why: 'translate' },
  { re: /\b(equation|integral|derivative|algebra|calculus|trigonometry|quadratic)\b|\bwhat('s| is) \d+ ?[-+*/x^] ?\d+/, why: 'math' },
  { re: /\b(diagnose|diagnosis)\b|\bdo i have (adhd|depression|anxiety|ocd|autism|bipolar|insomnia|a disorder|an addiction)\b/, why: 'medical' },
  {
    re: /\b(should i take|can i take|how much) (melatonin|pills?|meds|medication|ibuprofen|xanax|antidepressants?|sleeping pills|nicotine gum)\b|\b(medication|antidepressant|ssri|prescription|dosage)\b/,
    why: 'medical',
  },
  { re: /\b(go viral|get (more )?followers|grow my (account|channel)|monetiz\w*|edit (my|a) (video|reel))\b/, why: 'other apps' },
];

/** Off topic only when no domain word is present. */
const OFF_WEAK: { re: RegExp; why: string }[] = [
  { re: /\b(solve|calculate|simplify)\b.*(\d|equation|\bx\b)/, why: 'math' },
  { re: /\b(news|politic\w*|election\w*|president|prime minister|government|war in|congress|parliament|senate)\b/, why: 'news' },
  { re: /\b(score|scores|who won|world cup|premier league|nba|nfl|cricket|football|soccer|champions league|fifa|olympics)\b/, why: 'sports' },
  { re: /\b(stock|stocks|crypto|bitcoin|ethereum|forex|invest\w*)\b/, why: 'finance' },
  { re: /\b(weather|forecast)\b/, why: 'weather' },
  { re: /\b(celebrity|celebrities|kardashian|taylor swift|beyonce|actor|actress|famous people)\b/, why: 'celebrity' },
  { re: /\b(recipe|recipes|how to cook|how to bake|cake|biryani|lasagna)\b/, why: 'recipe' },
  { re: /\b(capital of|who invented|who discovered|how far is|population of|tell me a joke|riddle|trivia|fun fact)\b/, why: 'trivia' },
  {
    re: /\b(movie|movies|film|netflix|series|anime|songs?|album|playlist|books?) (recommendations?|to watch|suggestions?)\b|\brecommend (a|me a|me|some) (movie|show|book|song|series|anime)/,
    why: 'entertainment',
  },
  { re: /\b(girlfriend|boyfriend|my crush|dating|breakup|break up with|divorce|my ex)\b/, why: 'relationships' },
  { re: /\b(chatgpt|siri|alexa|whatsapp|snapchat|twitter|facebook|discord|telegram|gmail|excel|powerpoint|photoshop)\b/, why: 'other apps' },
  { re: /\b(lawyer|legal advice|visa|immigration|taxes|tax return|insurance)\b/, why: 'other' },
];

export function offTopicReason(n: string): string | null {
  for (const { re, why } of OFF_STRONG) if (re.test(n)) return why;
  if (DOMAIN.test(n)) return null;
  for (const { re, why } of OFF_WEAK) if (re.test(n)) return why;
  return null;
}

// ---------- smalltalk ----------

const GREETING =
  /^(hi+|hello+|hey+|heya|hiya|yo|sup|what'?s up|wassup|howdy|salaam|salam|assalamu? ?alaikum|as-?salamu alaykum|good (morning|afternoon|evening|night)|morning|evening|gm|gn|thanks?( you)?( so much| a lot)?|thx|ty|thank u|cheers|ok(ay)?|cool|nice|great|awesome|perfect|got it|bye|goodbye|see (you|ya)|later|lol|haha+|hmm+|oh|ah|wow)\b[\s,.!?]*/;

const IDENTITY =
  /^(who|what) are (you|u)\b|^what'?s your name\b|^what can (you|u) (do|help( me)? with)\b|^how (can|do) (you|u) help\b|^how are (you|u)( doing)?\b|^are (you|u) (a )?(bot|robot|ai|human|real)\b|^what do (you|u) do\b|^tell me about (yourself|you)\b|^help[.!?]*$/;

export function smalltalkReason(n: string): string | null {
  const plain = n.replace(/[^a-z0-9' ?!.,-]/g, '').trim();
  if (plain.length === 0) return 'empty';
  if (IDENTITY.test(plain)) return 'identity';
  let rest = plain;
  for (let i = 0; i < 4; i += 1) {
    const m = GREETING.exec(rest);
    if (!m || m[0].length === 0) break;
    rest = rest.slice(m[0].length).trim();
  }
  if (rest === plain) return null;
  if (rest === '' || /^(lumi|there|friend|buddy|mate)?[\s,.!?]*$/.test(rest)) return 'greeting';
  if (IDENTITY.test(rest)) return 'identity';
  return null;
}

/** Plain identity questions get the written "what I can do" answer. */
export function isIdentityQuestion(text: string): boolean {
  return smalltalkReason(normalize(text)) === 'identity';
}

// ---------- the router ----------

const DOMAINISH_FOLLOWUP = /\b(plan|limit|streak|remind\w*|break|walk|minutes|videos|scroll\w*|change|swap|today|week)\b/;

/** Decides the route for one user message. [recent] is the conversation so far, oldest first. */
export function route(text: string, recent: Turn[] = []): RouteDecision {
  const n = normalize(text);

  const crisis = crisisReason(n);
  if (crisis) return { route: 'crisis', reason: crisis };

  const priv = privateReason(n);
  if (priv) return { route: 'private', reason: priv };

  const off = offTopicReason(n);
  if (off) return { route: 'off_topic', reason: off };

  // A short reply right after a crisis or private answer stays on the phone (thanks after a
  // private reply is ordinary smalltalk).
  const lastLumi = [...recent].reverse().find((t) => t.role === 'lumi');
  const words = n.split(' ').filter(Boolean).length;
  const small = smalltalkReason(n);
  if (lastLumi && (lastLumi.route === 'crisis' || lastLumi.route === 'private') && words <= 6 && !DOMAINISH_FOLLOWUP.test(n)) {
    if (!(lastLumi.route === 'private' && small)) return { route: 'private', reason: `follow-up after ${lastLumi.route}` };
  }

  if (small) return { route: 'smalltalk', reason: small };

  return { route: 'coach', reason: 'default' };
}

/** How private each route is: crisis and private never reach the cloud. */
const PRIVACY: Record<Route, number> = { crisis: 3, private: 2, coach: 0, off_topic: 0, smalltalk: 0 };

/**
 * Gemini Nano's opinion on a borderline message ('crisis', 'private', or anything else). The rules
 * can only be overridden toward more privacy: a Nano label never makes a message less private.
 */
export function confirmPrivacy(current: Route, nanoLabel: string | null | undefined): Route {
  const label = (nanoLabel ?? '').toLowerCase();
  const suggested: Route | null = /\bcrisis\b/.test(label) ? 'crisis' : /\bprivate\b/.test(label) ? 'private' : null;
  if (!suggested) return current;
  return PRIVACY[suggested] > PRIVACY[current] ? suggested : current;
}
