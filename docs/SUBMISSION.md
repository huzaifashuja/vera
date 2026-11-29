# Vera: #BuildHybridAI submission text

Ready to paste into the Devpost form. Platform: **Android** (Gemini Nano via Firebase AI Logic).

---

## Elevator pitch (one line)

Vera helps people take back their attention from short-video feeds: Gemini Nano sorts what you watch on your phone, privately, while cloud Gemini turns only your daily numbers into a small, kind plan, and Lumi, a coaching agent, helps you follow through.

## The problem

Short-video feeds are built to be endless. Studies link heavy short-form video use with weaker attention and self-control, and one experiment found that 10 minutes of TikTok lowered how often people remembered a planned task (Nguyen and others, Psychological Bulletin 2025; Chiossi and others, CHI 2023). Screen-time apps only count minutes, but minutes are a weak signal: what you watch and how you lose control matter more (Orben and Przybylski 2019; Tang and others 2026). Knowing *what* someone watches is deeply personal, so it should never leave their phone.

## What Vera does

- **Sorts what you watch, on your phone.** While you scroll Instagram Reels, YouTube Shorts or TikTok, Vera reads each video's caption and on-screen text and keeps a few screenshots in memory. Every video gets an instant label from simple rules, then **Gemini Nano** refines it on the phone: brainrot or not, made with AI or not, plus mood, informational, ad, clickbait and shopping signals.
- **Sorting moments that respect Android's rules.** Nano only runs while Vera is on screen, so videos wait in a private queue. Vera sorts them at natural moments on a see-through screen over the video app (the check-in boxes, a checkpoint after 20 waiting videos, a notification after a session, or simply opening Vera), with live progress: "Sorting on this phone: 7 of 12. So far: 5 brainrot, 1 made with AI".
- **Gentle check-ins.** When brainrot minutes in a session reach your limit, or you keep watching lying down late at night, Lumi the red panda checks in with a short break, a reason grounded in research, and no shame.
- **A daily plan from your numbers.** Cloud Gemini turns daily totals (minutes, videos, steps, sleep, streak) and your goals into 3 small actions, with adaptive difficulty and evidence-based behaviour change methods (implementation intentions, habit stacking).
- **Lumi, a coaching agent that acts.** Ask "How did I do this week?", "Make today easier" or "Set my brainrot limit to 8 minutes". Lumi checks your real data with tools and proposes one change at a time that you confirm with a tap. It answers science questions only from Vera's knowledge base of verified studies, searched with Firestore vector search, and only talks about Vera's domain.
- **Safety first.** If someone says they want to end their life, Lumi answers on the phone with care and offers one tap to call or text a person they trust (set in setup, kept on the phone), emergency services (112 in Europe) or a crisis line directory (findahelpline.com). No games, no streaks, nothing sent to the cloud.
- **Streaks, breaks and habits.** Duolingo-style streaks with freezes and repair, four short break games, Health Connect steps and sleep, and an optional text-only daily Quran verse for Muslim users who opt in.

## How Vera uses Firebase AI Logic (hybrid by design)

Vera splits AI work by **how sensitive the data is**:

| Task | Where | Firebase AI Logic mode | Why |
|---|---|---|---|
| Labelling videos (screenshots + captions) | Gemini Nano on the phone | `ONLY_ON_DEVICE`, Nano 4 preview model option | What you watch never leaves the phone. Without Nano, the instant rules label stays. |
| Lumi's replies about feelings | Gemini Nano on the phone | `ONLY_ON_DEVICE` | Feelings stay private; a written reply if Nano is missing |
| Daily plan | Cloud Gemini | cloud (`GoogleAIBackend`, structured JSON) | Only numbers go out, so the cloud is safe and gives the richer plan |
| Lumi coaching (data questions, plan changes) | Cloud Gemini with function calling | cloud, 14 tools, thought signatures | Needs tools and longer context; only totals are shared |
| Finding the right study for a question | Cloud Function + Vertex AI embeddings + Firestore vector search | `gemini-embedding-001`, `findNearest` | Only the question is sent; the team adds articles without an app update |

An on-phone **privacy router** decides per message where Lumi answers (crisis, private, off-topic, small talk, coach), and can only ever move a message toward more privacy. Both on-device calls also check `inferenceSource == ON_DEVICE`, so a change in the SDK can never quietly send private content to the cloud.

**Other Firebase products:** Authentication (email and guest accounts that can be upgraded without losing data), Cloud Firestore (per-user data with strict security rules, plus vector search for Lumi's knowledge base), Cloud Functions (the knowledge-base search, with App Check enforced), App Check (Play Integrity, debug tokens for testing), Remote Config (check-in limits, sorting checkpoint, model choice and the knowledge base switch without a new build).

**Where it is in the code:** `modules/accessibility-reader/android/.../NanoClassifier.kt` and `NanoChat.kt` (on-device), `src/plan/ai/generatePlan.ts` (cloud plan), `src/agent/engine/cloudModel.ts` (Lumi's cloud agent loop), `src/agent/engine/router.ts` (privacy router), `functions/index.js` (knowledge-base search), `src/firebase/init.ts` (App Check).

## Value proposition

Most digital-wellbeing apps either count minutes (a weak signal) or send your viewing history to a server (a privacy problem). Vera understands *what* you watch with on-device AI, keeps that on your phone, and uses the cloud only where it is safe, to coach you with your numbers. The result is honest, private, research-grounded help that meets people at the moment they are scrolling.

## What we built during the submission period (from 11 Nov 2026)

Vera started as a capture prototype before the contest (an accessibility service that reads short-video captions, a rules labeller, a SmolVLM2 on-device model experiment, a Supabase backend and an early planner). During the submission period we:

- Moved the whole backend to **Firebase**: Authentication (email and guest), Firestore with security rules, App Check, Remote Config.
- Replaced the SmolVLM2 model (about 2 minutes per video, a 2.8 GB download) with **Gemini Nano through Firebase AI Logic**, on the phone only, with multi-screenshot grids and seven content signals.
- Built the **sorting screen** so Nano can work within Android's foreground rule, with checkpoints, session notifications and live progress.
- Moved the daily planner to **cloud Gemini through Firebase AI Logic** with App Check.
- Built **Lumi**, the coaching agent: privacy router, cloud function calling with tools, confirm-before-change, guardrails, on-phone memory, research and app knowledge tools, a crisis flow with an SOS contact, and a full chat experience with touch points across the app.
- Built **Lumi's knowledge base** on Firebase: Cloud Functions, Vertex AI embeddings and Firestore vector search over verified studies and app guides, with an upload pipeline for new articles.
- Added breaks games, lying-down check-ins, streak freezes and repair, guest mode, account restore, a verified research library with DOI links, the Vera rebrand and the Lumi mascot.

## Pre-existing work and third-party material

- **Our own earlier code:** the capture prototype listed above (accessibility capture, rules labeller, early planner) was written by our team before 11 Nov 2026. The SmolVLM2 experiment and the Supabase backend were removed and are not part of this build.
- **Open-source libraries:** React Native, Expo, React Native Firebase, ML Kit text recognition and the other packages in `package.json`, each under its own licence.
- **Content:** Quran verses in Arabic from Tanzil (copied verbatim and credited with a link, as its licence asks), English by Pickthall (1930, public domain). Fonts Fraunces and Figtree (SIL Open Font License). Studies are cited by DOI and never copied.
- **Tools:** we used AI coding assistants while building.

## Testing instructions for judges

1. Install the APK from the [GitHub Release](https://github.com/huzaifashuja/vera/releases/latest) on an Android phone (Android 8 or newer). On a Pixel 10 or Galaxy S25 family phone with the AICore developer preview on, the on-device parts use Gemini Nano; on other phones those parts fall back to rules and written replies (never to the cloud), and everything else works.
2. Open Vera and tap **Continue as a guest** (no login needed). Pick goals and answer the short setup.
3. Allow the accessibility service and usage access when asked, then scroll Instagram Reels, YouTube Shorts or TikTok for a minute.
4. Back in Vera: see Today, Feed and Insights; tap Lumi's card and ask "How did I do this week?", "Make today easier" or "Is brainrot real?" (answered from the verified studies, with doi.org links).
5. Privacy check: Lumi's replies show "On this phone" or "Gemini" under each message.

## Built with

React Native, Expo SDK 58, Kotlin, Firebase AI Logic (Gemini Nano on Android, Gemini cloud), Firebase Authentication, Cloud Firestore, App Check, Remote Config, React Native Firebase, ML Kit text recognition, Health Connect.
