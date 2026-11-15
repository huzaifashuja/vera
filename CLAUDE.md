# Sukoon (resume-poc)

## What this is
Hackathon app for sustaining healthy behaviours. It grew out of a POC that checked whether an Android AccessibilityService can read captions and titles from TikTok, Instagram and YouTube, with screenshot OCR as backup. Full plan: `C:\Users\PC\.claude\plans\pasted-content-id-f4cd-deep-oud-hashed-hamming.md`.

## Capture pipeline (native, `modules/accessibility-reader`)
1. The service only receives events from the target apps (a `packageNames` filter in `accessibility_service_config.xml` and `onServiceConnected`), so banking and other apps never reach it. Leaving a target app is noticed by `FrontCheck`: while a session runs, the service checks the window in front about once a second and ends the session after 2 s elsewhere.
2. While a target app is in front, `CaptureSession` ticks every 1s: it reads the a11y text and takes a screenshot (kept in memory, 512px; the first 0.6s into a reel, at least 1 and at most 3 kept per reel), runs ML Kit OCR, and groups the results per reel. Ticking pauses after 4s idle and stops when the user leaves. A reel left and returned to within 15s continues as one reel.
   - Watch threshold: under `WATCH_MIN_SECONDS` (1s) a reel is skimmed; from 1s it can go to the model.
3. When a reel is finished it gets an instant rules label, and SmolVLM2 on the phone refines it when it is downloaded and can run. It is stored in `NativeStore` (SQLite `sukoon.db`) and emitted to JS if JS is alive. Captures survive the app being swiped away.
4. Each app has a switch and there is a pause, both in SharedPreferences `sukoon_prefs`. A mascot overlay badge (`TYPE_ACCESSIBILITY_OVERLAY`) shows while capturing. There is a status notification but no foreground service.
5. Debugging: `adb logcat -s SukoonA11y`. The JS `getDiagnostics()` returns screenshot error codes.

## Scope (build order)
POC bug fixes, then screen time (UsageStats), the app shell and setup screen, streaks with Duolingo-style notifications, Health Connect, Supabase plus Gemini plan generation, and the SmolVLM2 on-device model. Only aggregates go to Supabase, plus the user's own `profiles` row (goals, setup answers, portable settings including the verse preference once answered), `user_actions` (daily tasks and whether they were done) and `break_sessions` (break levels and history) for restoring after a log out or on a new phone; never raw text or images. Phone-only settings (data sources, Health Connect types, the verse history) are kept per account in the local `phone_memory` through a log out, and the setup's phone steps show only what still needs the user (`src/auth/phoneSteps.ts`). No iOS code yet.

## Accounts and Supabase
- Supabase Auth (`src/auth`): email and password accounts, plus guest mode (an anonymous user that can add an email later and keep the same user id). Welcome offers Create account, I have an account, or Continue as a guest.
- Hosted settings: Confirm email off (accounts work at once), Anonymous sign-ins on, minimum password length 8. The confirmation-link code (`sukoon://auth/callback`) stays in place in case Confirm email is turned back on. `supabase/config.toml` matches.
- Edge functions: `generate-plan` (daily plan and limits), `model-url` (SmolVLM2 download links from the `SMOLVLM_LM_URL` and `SMOLVLM_MMPROJ_URL` secrets, so no private link ships in the APK), `delete-account`. Deploy and secrets: `supabase/README.md`; how it works: `docs/ARCHITECTURE.md` section 6.

## Config and testing
- Every URL, model and default lives in `.env` (template `.env.example`). `app.config.ts` copies only the app-safe keys into `extra`, `src/config.ts` reads them, and the classifier settings are pushed to native with `setConfig`.
- One model: SmolVLM2 on the phone (llama.cpp, `SmolVlmClassifier.kt`), picked on the Capture screen. Rules is the fallback on phones that cannot run it. There is no other model.
- Scripts: `npm run model:serve` (serves the SmolVLM2 files in `models/` with Range plus adb reverse; set `MODEL_URL=http://localhost:8000/`), `npm run functions:serve`.
- Windows builds need long paths turned on plus CMake 3.31 or newer (see `docs/TESTING.md`).
- Prebuild with `--no-clean`.

## Package names
- TikTok: com.zhiliaoapp.musically (TikTok Lite: com.zhiliaoapp.musically.go)
- Instagram: com.instagram.android
- YouTube: com.google.android.youtube

## Event schema (per reel)
{ reelId, app, ts, startTs, endTs, dwellMs, texts, ocrTexts, frameOcrUsed, frameCount, behaviorHint, category, tone, confidence, model, thumbBase64? }

Tone (`Tones.kt`): brainrot, low_mood, distress, rage_bait, doom_news, comparison, uplifting, neutral. `WellbeingWatch.kt` sends scrolling check-ins when per-session tone minutes cross the `NUDGE_*` limits in `.env`. Distress minutes and check-ins never leave the phone.

## Design
- Palette: Deep Oud #2C241B (text), Desert Rose #C28F83 (recovery states, fill only), Sand Dune #F4EFEA (background), Brushed Brass #B4905A (primary fill only; brass text uses #7A5A2B).
- Every colour and size comes from `src/theme.ts`, including the card surfaces, the Deep Oud `night` hero surface and the per-goal tints (`goalTint`).
- Layout: white cards on sand (`ui/Card`, `ui/Widgets`: StatTile, TileGrid, ListGroup, ListItem, Chip), with a dark hero card per screen (`NightCard`: soft brass and rose light plus fine dune lines from `Aurora`; the old star tiles read as formal) and a staggered `Reveal` on load. Never nest a card in a card.
- Type: Fraunces for display (200 for hero numerals, 300 for titles, 700 for headings), Figtree for body.
- react-native-svg percentage sizes render wrong here, so give SVG layers measured sizes.
- Rules kept from Hallmark (`.claude/skills/hallmark`):
  - no tracked uppercase labels;
  - no text joined with middle dots, no em dashes, no emoji icons;
  - 48dp tap targets;
  - no invented numbers.
- Logo: the Sukoon mark, a dark swoosh holding rose flame leaves and a bronze sphere, on sand. The source is the team's logo, `assets/brand/sukoon-logo.svg` (a VTracer trace; replace that file to change the logo).
  - `node scripts/make-mark.mjs` cleans it into `assets/brand/sukoon-mark.json`: the background and edge specks dropped, the shapes kept in their stacking order, one dark and one rose colour, the sphere as a true circle. Never edit that JSON by hand.
  - In the app it is `ui/Logo.tsx` (`LogoMark`, `Logo`, `LogoLockup` on the welcome screen).
  - Launcher, adaptive and monochrome icons, the splash and the notification icon `ic_stat_sukoon` (PNG per density) are generated by `node scripts/make-brand.mjs`. Rebuild after changing them.
- Mascot: Suki the camel (`assets/mascot/camel.png`) is a companion character, like Duolingo's owl, never the logo. Notifications speak as Suki.
  - It talks through `ui/MascotTip.tsx`: the Today nudge, the welcome, milestones and empty states.
  - It is also the large icon on notifications and the capture overlay badge.

## Research and breaks
- Every study the app cites is verified on doi.org and Crossref and listed in `docs/RESEARCH.md` and `src/research/references.ts` (with DOI links shown in the app). Never add a claim without a verified entry; never cite from memory; keep wording inside what the study found. No "brain training" claims.
- Quran verse (`src/faith`, opt-in; the show-or-not preference is in the profile once answered, the verses shown stay on the phone): a curated list from Tanzil and Pickthall (`scripts/make-verses.mjs`), on Today, after Breathe and Stretch and in the brainrot box. Tapping a verse opens `VerseScreen` with Mishary Alafasy's recitation, bundled and checksum-verified by `scripts/make-recitations.mjs` (the source states no redistribution license: get permission before a public release).
- Breaks (`src/breaks`): four short games (Oasis Blocks, Breathe with Suki, Stretch break, Find Suki). Each opens with an intro (how to play, this round's goal, the studies) before Start. `engine.ts` suggests one from the user's own data (session brainrot, session length, time of day, goals, break history), sets an adaptive level from past rounds, and builds a fresh seeded round each time. History is in the `break_sessions` table. Entry points: the brainrot box and Suki's "Take a break" open `sukoon://breaks`, and Today has a row.

## Stack
React Native, Expo SDK 58, Kotlin, ML Kit text-recognition, expo-file-system, expo-sharing
