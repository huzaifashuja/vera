# Sukoon: build and test on the phone

All settings live in **`.env`** (copied from `.env.example`). After you change it, run prebuild again or restart Metro with `npx expo start -c`.

## 1. One-time computer setup (Windows)

The new native libraries (`react-native-safe-area-context` and others) generate C++ object paths longer than 260 characters. That is why `assembleDebug` currently fails with `Filename longer than 260 characters` / `mkdir ... No such file`. A shorter project folder doesn't fix it: the object path alone is 275 characters. Fix the toolchain once:

1. **Turn on long paths** (PowerShell **as Administrator**), then sign out and back in:
   ```powershell
   New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force
   ```
2. **Install a long-path-aware CMake.** In Android Studio, open SDK Manager, go to SDK Tools, tick Show Package Details, and install **CMake 3.31.x or newer**. It ships ninja 1.12; the installed 3.22.1 ships ninja 1.10, which can't handle long paths.
3. **Point the build at it:** add this line to `android/local.properties`, using the version you installed:
   ```
   cmake.dir=C\:\\Users\\PC\\AppData\\Local\\Android\\Sdk\\cmake\\3.31.6
   ```
   `expo prebuild --no-clean` keeps this file. A `--clean` prebuild deletes it, so add the line again after one.
4. Delete `C:\sk`, a temporary copy left over from a build experiment.

## 2. Model on this computer

1. Sign in on huggingface.co, open https://huggingface.co/google/gemma-3n-E2B-it-litert-preview and **accept the Gemma license**. It is gated: until you accept, downloads return 403.
2. Run `npm run model:download`. This saves about 3 GB to `models/gemma-3n-e2b.task` and resumes if it stops.
3. Optional: classify on the RTX 5060 instead of the phone. Install Ollama, run `ollama pull gemma3:4b` (about 3.3 GB, fits in 8 GB of VRAM, reads images), then set `COMPUTER_CLASSIFIER_URL=http://localhost:11434` in `.env`.

## 3. Build and run

```bash
npx expo prebuild --platform android --no-install --no-clean
npx expo run:android            # phone connected, USB debugging on
npm run model:serve             # serves the model and runs adb reverse (model + Ollama ports)
adb logcat -s SukoonA11y        # native log
```

## 4. Test checklist

**Setup flow:** Welcome, then Goals, Baseline, Readiness, Model (SmolVLM2), Permissions, then Apps.
- **Model download:**
  - Progress moves.
  - Turn Wi-Fi off and on (or stop `model:serve` and start it again): it shows "Waiting for a connection" and resumes from the same byte, not from 0.
  - Kill the app mid-download and reopen it: it continues.
  - "Continue without it" puts the app in rules mode.
- **Permissions:** Accessibility, Usage access, Health Connect, Notifications, Background.
- **Samsung:** after every new install, switch the accessibility service off and on again (screenshot permission only applies after that).

**Capture** (logcat `SukoonA11y`):
- Open Instagram: you get `session start` and the camel badge appears. Scroll: a tick every 1.5 s. Stop scrolling: `idle` after about 4 s.
- Press Home: `session stop` and the badge disappears. Return: the session starts again.
- Lock the screen: `session stop reason=screen off`.
- Turn TikTok off in the app: no badge and no rows for TikTok.
- Swipe Sukoon away from recents and scroll Reels for 2 minutes. Reopen: the new reels are in the Capture tab.
- Screenshots fail: the Capture tab shows the error code in words.
- Each reel row shows a category and `classified by` (`rules`, `gemma3n` or `computer:gemma3:4b`).

**Today and streaks:**
- Mark an action done: the streak strip fills today and the count goes up.
- Notifications: set the phone clock to 21:29 with today not done. The "at risk" notification shows the camel. Mark an action done and the pending ones are cancelled. Reboot the phone: they are scheduled again.
- Miss a day with a freeze: the streak is kept and the day shows rose. Miss with no freeze: a repair banner shows, and one action within 2 days restores the streak.

**Insights:** minutes per app should be within a few minutes of Digital Wellbeing. Content categories, steps and sleep come from Health Connect; enter test data in the Health Connect app.

**Offline:**
- Airplane mode: the app opens with the cached or starter plan, with no spinner hanging longer than 15 s.
- Back online: it syncs again by itself.

**Supabase** (optional; empty keys means offline):
1. `supabase start`, `supabase db reset`, then put `GEMINI_API_KEY` in `.env`.
2. `npm run functions:serve`.
3. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `.env` and rebuild.
4. Today shows a Gemini plan. If Gemini fails, it shows the fallback plan.

## 5. Video counting test cases (on the phone)

How to run them:
- **Swipes:** `adb shell input swipe 360 1000 360 200 350` (720x1600 screen). Start in the middle of the video so the swipe never lands on a button such as an ad's "Sign up".
- **Screenshots:** take one 1 s after every swipe. Apps ignore some synthetic swipes, so a count only counts as wrong when the screenshots show the app really moved.
- **Counts:** read "Videos today" and "skimmed" on the Feed tab before and after; the final build cannot be read with `run-as`.
- **Ads:** check them in the screenshots (Sponsored or Ad label) or on the Capture tab.
- **Logs:** `adb logcat -s SukoonA11y` shows `reel app=...`, `rewatch`, `non-video screen` and `model queue recovered`.

| ID | Case | Steps | Expected | Result, final APK, 2026-11-08 |
|---|---|---|---|---|
| C1 | TikTok count | Open For You, 5 swipes | One row per video, split at the swipe (within about 1 s) | Pass: Feed 61 to 66 for 5 logged videos |
| C2 | Skim threshold | Swipe twice with about 1 s between | Under 1.5 s is skimmed (counted, no model); 1.5 s and over is watched | Pass: 1.42 s and 1.28 s skimmed, skimmed 3 to 5 |
| C3 | TikTok Lite count | 3 swipes | One row per video; the app's AI label is caught without the model | Pass: 4 counted |
| C4 | Instagram Reels | Reels tab, 3 swipes | One row per reel; ads stored, not counted | Pass: Mashreq ad not counted |
| C5 | Instagram home feed | Scroll the feed and stories | Photos, carousels and stories not counted | Pass (earlier build) |
| C6 | Instagram Lite | Reels tab, 3 swipes | Reels counted, home feed (no text) not | Pass: 4 counted |
| C7 | YouTube Shorts | Shorts feed, 3 swipes | Shorts and live streams counted, image posts and loading screens not, ads not counted | Pass: MrBeast "Sponsored" not counted, loading screen not counted |
| C8 | Rewatch | Watch a reel, leave the app, reopen it on the same reel | Stored as "Seen again", not counted twice | Pass: TikTok and Instagram |
| C9 | Interruption | A permission dialog or the notification shade covers the app | Capture pauses, then resumes; the same video is not counted again | Pass |
| C10 | Removed from recents | Swipe Sukoon away, scroll Reels | Capture keeps running (badge shows) | Pass (earlier build; recents would not open through the phone's third-party launcher this time) |
| C11 | Restart with a model backlog | Scroll, then restart the service (reinstall, or kill the process on a test build) | `model queue recovered: N waiting, N queued again`, then each is labelled | Pass: 3 recovered after reinstall; 4 on the test build |
| C12 | Crash during a model call | Test build: kill the process during a call, then again during the retry | `model_running`, then `model_retry`, then `model_failed`; no loop | Pass (test build) |
| C13 | Live counts | Watch videos with Sukoon's Feed tab open afterwards | Feed number matches the log without reopening | Pass: every check matched exactly |
| C14 | Daily limit | Pass the daily limit | One notification "You reached your daily limit" | Pass |
| C15 | Model speed | Watch a few videos over 1.5 s | Gemma 3 1B answers `brainrot=.. ai=..` in about 15 to 23 s | Pass |

Known limits:
- **YouTube:** it sends no scroll events, so a new Short is noticed from its text 1 to 2 s after the swipe.
- **Restarts:** the reel on screen during a service restart loses the seconds before the restart; it is still counted once.

## 6. Automated tests

- `npx tsc --noEmit`, then `npx jest` (streak engine, parsing; 22 tests).
- `cd android && ./gradlew :accessibility-reader:testDebugUnitTest` (48 tests):
  - `VideoTextTest`: short-video markers per app, Instagram Lite, ads, interface text.
  - `ReelKeysTest`: reel keys, boundaries after swipes, rewatch window, the recent list surviving a restart.
  - `ModelAnswerTest`: every answer format the models produced, and the AI guess guard.
  - `TriageSignalsTest`: AI labels, AI tools, brainrot tags.
- **Model comparison:** Gemma 3n against SmolVLM2 on labelled screenshots, on a phone or a PC. See [MODEL_TESTING_GUIDE.md](MODEL_TESTING_GUIDE.md).
- **Real captions:** `TriageSignalsTest` also runs on real captures through the `TRIAGE_SAMPLES` environment variable. Keep those files local and never commit them.

## Before any release build
- Remove `usesCleartextTraffic: true` from `app.json` (it exists only for the http model download from this computer).
- Make sure `MODEL_URL` is an https link, and leave `GEMMA_DOWNLOAD_TOKEN` empty for anything public (anyone holding the APK can read it).
- Don't set `CLASSIFIER_MODE=computer` (never send frames to a computer in production).
