# Vera (resume-poc, formerly Sukoon)

## What this is
Hackathon app for sustaining healthy behaviours. It grew out of a POC that checked whether an Android AccessibilityService can read captions and titles from TikTok, Instagram and YouTube, with screenshot OCR as backup. Full plan: `C:\Users\PC\.claude\plans\pasted-content-id-f4cd-deep-oud-hashed-hamming.md`.

## Capture pipeline (native, `modules/accessibility-reader`)
1. The service only receives events from the target apps (a `packageNames` filter in `accessibility_service_config.xml` and `onServiceConnected`), so banking and other apps never reach it. Leaving a target app is noticed by `FrontCheck`: while a session runs, the service checks the window in front about once a second and ends the session after 2 s elsewhere.
2. While a target app is in front, `CaptureSession` ticks every 1s: it reads the a11y text and takes a screenshot (kept in memory, 512px; the first 0.6s into a reel, at least 1 and at most 4 kept per reel), runs ML Kit OCR, and groups the results per reel. Ticking pauses after 4s idle and stops when the user leaves. A reel left and returned to within 15s continues as one reel.
   - Watch threshold: under `WATCH_MIN_SECONDS` (1s) a reel is skimmed; from 1s it can go to the model.
3. When a reel is finished it gets an instant rules label, and Gemini Nano on the phone (Firebase AI Logic, `ONLY_ON_DEVICE`, `NanoClassifier.kt`) refines it when the phone has Nano. Never the cloud: what someone watches stays on the phone. Nano only runs while Vera is in front, so reels captured in other apps stay `queued` and are labelled when Vera opens. Their screenshots wait for that in Vera's private no-backup storage (`FrameStash.kt`, deleted once labelled, on Delete captured data, or after 24 h). Nano takes one image per call, so 2 to 4 screenshots go as one 2x2 grid. It is stored in `NativeStore` (SQLite `sukoon.db`) and emitted to JS if JS is alive. Captures survive the app being swiped away.
   - Sorting screen (`SortActivity.kt`): Nano needs Vera on top, so the check-in boxes open as a see-through Vera screen on phones with Nano, plus a checkpoint once `SORT_EVERY_VIDEOS` (20) videos wait (at most `SORT_MAX_PER_DAY`) and a notification after a session (`SORT_NOTICE_MIN`). Nano sorts the waiting videos while it is open. Debug: `adb shell am broadcast -n com.resumepoc.app/expo.modules.accessibilityreader.EvalReceiver --es mode sort --es kind checkpoint|session|brainrot|night|winddown`.
4. Each app has a switch and there is a pause, both in SharedPreferences `sukoon_prefs`. A mascot overlay badge (`TYPE_ACCESSIBILITY_OVERLAY`) shows while capturing. There is a status notification but no foreground service.
5. Debugging: `adb logcat -s VeraA11y`. The JS `getDiagnostics()` returns screenshot error codes.

## Scope (build order)
POC bug fixes, then screen time (UsageStats), the app shell and setup screen, streaks with Duolingo-style notifications, Health Connect, Firebase plus Gemini plan generation, and Gemini Nano on the phone. Only aggregates go to Firestore, plus the user's own `profiles` row (goals, setup answers, portable settings including the verse preference once answered), `user_actions` (daily tasks and whether they were done) and `break_sessions` (break levels and history) for restoring after a log out or on a new phone; never raw text or images. Phone-only settings (data sources, Health Connect types, the verse history) are kept per account in the local `phone_memory` through a log out, and the setup's phone steps show only what still needs the user (`src/auth/phoneSteps.ts`). No iOS code yet.

## Accounts and Firebase (branch `firebase-hybrid`, for #BuildHybridAI)
- Firebase Auth (`src/auth`): email and password accounts, plus guest mode (anonymous sign-in, linked to an email later with the same uid). Welcome offers Create account, I have an account, or Continue as a guest. No email confirmation. The app asks for 8-character passwords.
- Firestore (`src/sync`): `users/{uid}` (profile) with `daily_aggregates`, `plans`, `user_actions`, `break_sessions` below it; `firestore.rules` lets each user reach only their own. Delete account runs in the app.
- Knowledge base (`functions/`, `docs/KNOWLEDGE.md`): Firestore vector search behind the `kbSearch` Cloud Function (Vertex AI embeddings), used by Lumi's research and how-Vera-works tools; the on-phone library is the fallback. Add articles in `knowledge/articles`, then `npm run kb:upload`.
- Firebase AI Logic, two calls only: Gemini Nano on the phone for videos (`ONLY_ON_DEVICE`, Nano 4 via `OnDeviceModelOption.PREVIEW`, needs the AICore developer preview), and cloud Gemini for the daily plan (`src/plan/ai/generatePlan.ts`, `ONLY_IN_CLOUD` in effect, totals only). Never add a cloud fallback for video content.
- App Check (`src/firebase/init.ts`): Play Integrity, or the debug provider in development and for the judges' APK (`APP_CHECK_DEBUG`, `APP_CHECK_DEBUG_TOKEN`; never commit the token).
- `google-services.json` is gitignored: each developer adds their own. Firebase libraries are built with Kotlin 2.4, so `plugins/withKotlinMetadataSkip.js` skips the metadata check.

## Lumi, the conversational coach (`src/agent`, spec `docs/AGENT.md`)
- One agent behind an on-phone router: crisis (fixed safety reply, no model), private (Gemini Nano on the phone only, `NanoChat.kt`; written reply if no Nano), off_topic (scope reply), smalltalk, coach (cloud Gemini with 13 tools via Firebase AI Logic function calling).
- Write tools (swap action, mark done, limits, reminder, snooze check-ins, remember, forget) never run until the user taps Yes. Guardrails check every reply; memory and the conversation stay on the phone (SQLite).
- Gemini 3 needs each function call sent back with its thought signature and tool results in a user turn (`engine/cloudModel.ts`).
- Chat UI `src/screens/lumi`, route `Lumi` (`vera://lumi?entry=...`); entry points on Today, Breaks, Settings and the check-in boxes.

## Config and testing
- Every URL, model and default lives in `.env` (template `.env.example`). `app.config.ts` copies only the app-safe keys into `extra`, `src/config.ts` reads them, and the classifier settings are pushed to native with `setConfig`.
- Video labels: Gemini Nano on the phone, picked on the Capture screen; Rules on phones without it. AICore owns the Nano download (no pause or delete).
- Windows builds need long paths turned on (see `docs/TESTING.md`).
- Prebuild with `--no-clean`.
- APKs are arm64 only (`plugins/withArm64Only.js`, about 79 MB). For the x86_64 emulator: `./gradlew assembleRelease -PreactNativeArchitectures=x86_64`.

## Package names
- TikTok: com.zhiliaoapp.musically (TikTok Lite: com.zhiliaoapp.musically.go)
- Instagram: com.instagram.android
- YouTube: com.google.android.youtube

## Event schema (per reel)
{ reelId, app, ts, startTs, endTs, dwellMs, texts, ocrTexts, frameOcrUsed, frameCount, behaviorHint, category, tone, aiGenerated, sentiment, informational, isAd, clickbait, shopping, confidence, model, thumbBase64? }

Content signals (`ContentSignals.kt`): sentiment (positive, negative, neutral), informational, ad, clickbait, shopping (pushes to buy or spend). Each video gets an instant keyword guess (English plus German, French, Spanish, Italian, Dutch, Portuguese, Polish), and Gemini Nano refines it in the same call that answers brainrot and AI-made (`NanoPrompt`, seven lines). Rules only ever say yes; an explicit ad label stays an ad. Stored per video (`content_items`, DB version 7) and as daily flags; shown on Insights ("What your feed was made of") and as chips on Capture.

Tone (`Tones.kt`): brainrot, low_mood, distress, rage_bait, doom_news, comparison, uplifting, neutral. `WellbeingWatch.kt` sends scrolling check-ins when per-session tone minutes cross the `NUDGE_*` limits in `.env`. Distress minutes and check-ins never leave the phone.

## Design
- Market: Europe (rebranded from Sukoon for the Middle East).
- Palette: Deep Forest Green #1B4332 (primary fill, linen text on it), Nordic Sage #52796F (secondary, category badges), Terracotta Coral #D97A53 (accent: highlights, key figures, recovery states), Pale Mint #E8F1ED and Soft Peach #F6E3D8 (tints), Pure Linen #F9FBF9 (background), Soft Slate #E2E8E5 (borders), Deep Charcoal #152920 (text), Midnight Navy #1A2233 (the `night` hero, lit by sage and coral light), Muted Pine #4A5D54 (secondary text).
- Every colour and size comes from `src/theme.ts` (role names: `primary`, `accent`, `sage`, `night`, ...), including the card surfaces, the per-goal tints (`goalTint`) and the feed lens colours. On the dark hero, the primary is `primaryGlow` (light sage); forest on navy does not read. The native check-in boxes share their views and hex values in `BoxViews.kt` (also used by `OverlayBadge.kt` and `Lumi.kt` copies).
- Layout: white cards on linen (`ui/Card`, `ui/Widgets`: StatTile, TileGrid, ListGroup, ListItem, Chip), with a dark hero card per screen (`NightCard`: soft forest and coral light plus fine hill lines from `Aurora`) and a staggered `Reveal` on load. Never nest a card in a card.
- Type: Fraunces for display (200 for hero numerals, 300 for titles, 700 for headings), Figtree for body.
- react-native-svg percentage sizes render wrong here, so give SVG layers measured sizes.
- Rules kept from Hallmark (`.claude/skills/hallmark`):
  - no tracked uppercase labels;
  - no text joined with middle dots, no em dashes, no emoji icons;
  - 48dp tap targets;
  - no invented numbers.
- Logo: the Vera mark, a forest ring of two swooshes holding four sage leaves around a coral dot, with the VERA wordmark. The source is the team's logo, `assets/brand/vera-logo-source.png` (replace it to change the logo).
  - `python scripts/make-brand.py` traces it into smooth Bezier outlines (`assets/brand/vera-mark.json`, `vera-logo.svg`, transparent `vera-logo.png` and `vera-mark.png`) and renders the launcher, adaptive and monochrome icons, the splash, the favicon and the notification icon `ic_stat_vera` (PNG per density). Never edit those outputs by hand.
  - In the app it is `ui/Logo.tsx` (`LogoMark`, `Wordmark`, `Logo`, `LogoLockup` on the welcome screen).
- Mascot: Lumi the red panda is a companion character, like Duolingo's owl, never the logo. Notifications speak as Lumi.
  - `python scripts/make-poses.py` cuts the ten poses out of `assets/mascot/source/lumi-poses.webp` (alpha matting, colour decontamination) into `assets/mascot/poses` (full and `-face` close-ups, 512 px), `assets/mascot/lumi.png` and the native `mascot*.png` drawables. `ui/MascotImage.tsx` maps older pose names (sleepy, proud, ...) to the closest of the ten.
  - It talks through `ui/MascotTip.tsx`: the Today nudge, the welcome, milestones and empty states.
  - It is also the large icon on notifications and the capture overlay badge.
- Kept from Sukoon on purpose (renaming would wipe users' data): `sukoon.db`, `sukoon-app.db`, `sukoon_prefs`, `sukoon_recent`, the notification channel ids, the break ids `oasis_blocks` and `find_suki`, the find item id `suki`. The deep link scheme is now `vera://`.

## Research and breaks
- Every study the app cites is verified on doi.org and Crossref and listed in `docs/RESEARCH.md` and `src/research/references.ts` (with DOI links shown in the app). Never add a claim without a verified entry; never cite from memory; keep wording inside what the study found. No "brain training" claims.
- Quran verse (`src/faith`, opt-in, for Muslim users; the show-or-not preference is in the profile once answered, the verses shown stay on the phone): text only, a curated list from Tanzil (Arabic, copied verbatim, credited with a link) and Pickthall (1930, public domain) built by `scripts/make-verses.mjs`, on Today, after Breathe and Stretch and in the brainrot box. No recitation audio: it had no redistribution licence and was removed with its playback screen.
- Breaks (`src/breaks`): four short games (Moss Blocks, Breathe with Lumi, Stretch break, Find Lumi in a forest valley). Each opens with an intro (how to play, this round's goal, the studies) before Start. `engine.ts` suggests one from the user's own data (session brainrot, session length, time of day, goals, break history), sets an adaptive level from past rounds, and builds a fresh seeded round each time. History is in the `break_sessions` table. Entry points: the brainrot box and Lumi's "Take a break" open `vera://breaks`, and Today has a row.

## Stack
React Native, Expo SDK 58, Kotlin, ML Kit text-recognition, Firebase (AI Logic, Auth, Firestore, App Check, React Native Firebase 27), expo-file-system, expo-sharing
