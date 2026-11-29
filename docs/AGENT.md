# Lumi, the conversational coach

Lumi is Vera's red panda companion. As an agent it is a **coach that acts**, not a chatbot: it
answers from the user's own numbers, changes the plan, limits and reminders (after the user taps
Yes), and starts breaks. It only talks about Vera's domain. The contract is `src/agent/types.ts`.

## What Lumi is for (the only allowed domain)

- Short-video use: scrolling time, videos, brainrot and AI-made videos, sessions, check-ins, urges to scroll.
- The five goals: move more, sleep better, eat well, smoke less, scroll less; the daily plan and its actions.
- Streaks, freezes, reminders, breaks (Moss Blocks, Breathe, Stretch, Find Lumi).
- How the user feels about these habits (stress, boredom, low mood around scrolling or sleep).
- How Vera works and what stays on the phone; the studies the app cites (`src/research/references.ts` only).

Anything else (homework, code, news, trivia, relationships advice beyond habits, medical or
medication questions, diagnosis, other apps' help) gets a warm one-line scope reply and an offer
of something Lumi can do. Lumi never claims to be a therapist or a doctor.

## The router (on the phone, before any model)

Order matters; the first match wins.

1. **crisis**: self-harm, suicide, wanting to die ("I don't want to be here anymore"), "I'm not
   safe", eating-disorder harm, abuse or immediate danger (false-positive guards such as "dying to
   try" stay). The first reply is a fixed template, no model and nothing sent anywhere:
   acknowledge and care ("I'm really sorry you're feeling this much pain. Thank you for telling me.
   You matter, and you don't have to carry this alone."), name the trusted contact if one is saved,
   and say Lumi is listening. Lumi asks no safety question and offers no preset safety buttons: Vera is not a safety service and nobody acts on a tap, so the card points to real people. It carries a **support card** (`ToolCard` type `support`,
   `src/screens/lumi/SupportCard.tsx`): Call and Text the trusted contact (the text is prefilled
   "I'm not okay right now. Can you call me?"), Call emergency services (112 only where 112 works
   on mobiles: the EU and EEA, the UK, Switzerland and other European 112 countries, from the
   phone's locale region; elsewhere "your local emergency number" and no call button), and Find a
   crisis line near you (findahelpline.com, a free directory). No other phone number is ever named.
   With no contact saved the card offers "Add someone you trust". No quick replies.
   **Crisis mode** (`engine/crisis.ts`): the rest of that conversation stays crisis until the user
   clears it or 24 hours pass since the last support card. A typed "I'm not safe" urges emergency services or the contact now and shows the card again; a typed "I'm safe for now" gets "I'm glad. I'm here. Do you want to tell me what's been happening?"; new risk words
   bring the card back. Anything else goes to Gemini Nano on the phone only with a crisis prompt
   (listen, tell them they matter, encourage reaching out, nothing else), with written listening
   replies as the fallback. Never the cloud, and never a break, game, breathe or stretch card, a
   streak, plan or limit, a "take a break", or a promise of secrecy beyond "this stays on your
   phone".
   **Someone you trust** (`src/support`): optional, asked in setup after the verse step ("Not now"
   skips it) and editable in Settings > Support, which also has "If you are in danger". Name and
   number stay on this phone only (SQLite kv, kept per account in `phone_memory` through a log
   out); never synced, never in any prompt, cloud or Nano (`redactContact` strips it from the
   messages before Nano sees them).
2. **private**: the user talks about how they feel, or about what they watched in detail. Answered
   by Gemini Nano on the phone only (`NanoPort`), or a written reply when Nano is missing or fails.
   Never the cloud. Listening first: reflect the feeling, say it makes sense, ask one open
   question. No card and no activity on the first turns. An activity is offered only when the user
   asks for something to do ("What can I do?", then with the Breathe card) or, as an option, after
   two private turns ("we could try a few slow breaths, or keep talking"). Distress words go to the
   crisis route instead.
3. **off_topic**: clearly outside the domain (keyword and pattern lists, plus the coach model's own
   `out_of_scope` signal). Template reply.
4. **smalltalk**: greetings, thanks, "who are you". Short template or Nano reply, no tools.
5. **coach**: everything else in the domain. Cloud Gemini (Firebase AI Logic, ONLY_IN_CLOUD) with
   function calling over the tools below, a `UserSnapshot` of numbers, and the recent turns.

Rules are deterministic and unit tested; when Nano is available it may confirm a borderline
private/coach decision, but rules can only be overridden toward more privacy, never less.

**History.** Private and crisis replies from Nano get the last 4 messages (`NANO_HISTORY_TURNS`),
with the trusted contact removed. Before a cloud call every private and crisis exchange is stripped
(`cloudHistory`), and only then is the 12-turn window cut.

## Tools (src/agent/tools)

Read (run at once): `get_today`, `get_usage` (range: today, week, two weeks; minutes, videos,
brainrot), `get_streak`, `suggest_break`, `get_research` (verified studies and Vera guides from the knowledge base on Firebase, docs/KNOWLEDGE.md; on-phone library as fallback), `explain_vera` (how Vera works, same knowledge base),
`get_memory`.
Write (need the user's Yes): `swap_action`, `mark_action_done`, `set_limit` (brainrot session
minutes 5 to 20, daily videos 20 to 300, daily screen minutes 30 to 480, the same bounds as the
plan), `set_reminder` (time of day), `snooze_checkins` (30, 60 or 120 minutes), `remember`,
`forget`. `start_break` opens a game after the user taps the break card (UI action, not a model call).

Each tool validates its arguments itself. Tool results carry numbers and short strings only, never
captions, OCR text or video titles.

## The loop (coach route)

system prompt (persona, scope, safety, style) + snapshot + last 12 turns that are not private or crisis + the user message
-> model -> function calls? run read tools (max 5 steps), turn write tools into one PendingAction
and stop -> final text -> guardrails -> turn with cards, pending action and up to 3 suggestions.
Confirm Yes runs the tool, then Lumi says what changed in one sentence (template, no model call).

## Guardrails on every reply

No medical or diagnostic claims, no medication advice, no numbers that are not in the snapshot or
a tool result, citations only from references.ts, no em dashes, no emoji, at most about 80 words,
plain warm English. A reply that breaks a rule is replaced by a safe template. Daily message cap.
Gemini busy or offline: a short honest reply and the offer to try again; read tools still answer
"how much did I scroll" questions from templates without the model.
Crisis and private replies also pass `checkSensitive`: no breaks, games, streaks, plans, limits or
tasks, no promise of secrecy, and in a crisis no activities (walk, stretch, breathing exercise) and
no numbers at all. A Nano reply that fails is replaced by a written one.

## Memory

Lumi remembers only what the user asks it to ("remember that I work night shifts"), up to 20 facts,
on the phone, shown and deletable in Settings > What Lumi remembers. Conversations stay on the
phone (SQLite) and are cleared on log out and delete account.

## Persona and style

Lumi is calm, warm and brief, a friend who knows habit science, never preachy. Second person,
short sentences, one idea per message, ends with at most one question. Celebrates small wins.
Never shames scrolling. Uses the user's numbers ("you watched 42 minutes less than yesterday").
