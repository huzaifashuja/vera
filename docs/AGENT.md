# Lumi, the conversational coach

Lumi is Vera's red panda companion. As an agent it is a **coach that acts**, not a chatbot: it
answers from the user's own numbers, changes the plan, limits and reminders (after the user taps
Yes), and starts breaks. It only talks about Vera's domain. The contract is `src/agent/types.ts`.

## What Lumi is for (the only allowed domain)

- Short-video use: scrolling time, videos, brainrot and AI-made videos, sessions, check-ins, urges to scroll.
- The five goals: move more, sleep better, eat well, smoke less, scroll less; the daily plan and its actions.
- Streaks, freezes, reminders, breaks (Oasis Blocks, Breathe, Stretch, Find Lumi).
- How the user feels about these habits (stress, boredom, low mood around scrolling or sleep).
- How Vera works and what stays on the phone; the studies the app cites (`src/research/references.ts` only).

Anything else (homework, code, news, trivia, relationships advice beyond habits, medical or
medication questions, diagnosis, other apps' help) gets a warm one-line scope reply and an offer
of something Lumi can do. Lumi never claims to be a therapist or a doctor.

## The router (on the phone, before any model)

Order matters; the first match wins.

1. **crisis**: self-harm, suicide, wanting to die, eating-disorder harm, abuse or immediate danger.
   A fixed, warm safety reply: you deserve support right now, please contact your local emergency
   number or a crisis line, or someone you trust; Lumi stays with them; a Breathe break offered.
   No model, nothing sent anywhere, no invented phone numbers.
2. **private**: the user talks about how they feel, or about what they watched in detail. Answered
   by Gemini Nano on the phone only (`NanoPort`). If Nano is missing or fails: a kind written reply
   from templates plus an offer (Breathe, a short walk, talk about the plan). Never the cloud.
3. **off_topic**: clearly outside the domain (keyword and pattern lists, plus the coach model's own
   `out_of_scope` signal). Template reply.
4. **smalltalk**: greetings, thanks, "who are you". Short template or Nano reply, no tools.
5. **coach**: everything else in the domain. Cloud Gemini (Firebase AI Logic, ONLY_IN_CLOUD) with
   function calling over the tools below, a `UserSnapshot` of numbers, and the recent turns.

Rules are deterministic and unit tested; when Nano is available it may confirm a borderline
private/coach decision, but rules can only be overridden toward more privacy, never less.

## Tools (src/agent/tools)

Read (run at once): `get_today`, `get_usage` (range: today, week, two weeks; minutes, videos,
brainrot), `get_streak`, `suggest_break`, `get_research` (topic -> verified studies only),
`get_memory`.
Write (need the user's Yes): `swap_action`, `mark_action_done`, `set_limit` (brainrot session
minutes 5 to 20, daily videos 20 to 300, daily screen minutes 30 to 480, the same bounds as the
plan), `set_reminder` (time of day), `snooze_checkins` (30, 60 or 120 minutes), `remember`,
`forget`. `start_break` opens a game after the user taps the break card (UI action, not a model call).

Each tool validates its arguments itself. Tool results carry numbers and short strings only, never
captions, OCR text or video titles.

## The loop (coach route)

system prompt (persona, scope, safety, style) + snapshot + last 12 turns + the user message
-> model -> function calls? run read tools (max 5 steps), turn write tools into one PendingAction
and stop -> final text -> guardrails -> turn with cards, pending action and up to 3 suggestions.
Confirm Yes runs the tool, then Lumi says what changed in one sentence (template, no model call).

## Guardrails on every reply

No medical or diagnostic claims, no medication advice, no numbers that are not in the snapshot or
a tool result, citations only from references.ts, no em dashes, no emoji, at most about 80 words,
plain warm English. A reply that breaks a rule is replaced by a safe template. Daily message cap.
Gemini busy or offline: a short honest reply and the offer to try again; read tools still answer
"how much did I scroll" questions from templates without the model.

## Memory

Lumi remembers only what the user asks it to ("remember that I work night shifts"), up to 20 facts,
on the phone, shown and deletable in Settings > What Lumi remembers. Conversations stay on the
phone (SQLite) and are cleared on log out and delete account.

## Persona and style

Lumi is calm, warm and brief, a friend who knows habit science, never preachy. Second person,
short sentences, one idea per message, ends with at most one question. Celebrates small wins.
Never shames scrolling. Uses the user's numbers ("you watched 42 minutes less than yesterday").
