# Sukoon: build and test on the phone

All settings live in **`.env`** (copied from `.env.example`). After you change it, run prebuild again or restart Metro with `npx expo start -c`.

## 1. One-time computer setup (Windows)

Some native libraries (`react-native-safe-area-context` and others) generate C++ object paths longer than 260 characters. (llama.cpp, which used to be compiled into the app, is gone, so the on-device model adds nothing to this.) That is why `assembleDebug` currently fails with `Filename longer than 260 characters` / `mkdir ... No such file`. A shorter project folder doesn't fix it: the object path alone is 275 characters. Fix the toolchain once:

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

## 2. Firebase and the model

Accounts, data and the daily plan need a Firebase project: put your `google-services.json` in the repo root and set it up as described in the README, "Firebase setup". Without the file the build runs offline with the starter plan.

The on-device model is Gemini Nano, which Android (AICore) downloads and stores. There is nothing to put on this computer and no model server. To test it the phone needs Gemini Nano. By default the app asks for Gemini Nano 4, which needs the phone enrolled in the AICore developer preview. Phones without Nano use rules.

On-device inference only runs while Sukoon is in the foreground. Videos captured in other apps keep their rules label and are labelled from their text when you open Sukoon.

For a release APK that other people sideload, set `APP_CHECK_DEBUG=true` and `APP_CHECK_DEBUG_TOKEN` in `.env` and register the token in the Firebase console (App Check, Manage debug tokens).

## 3. Build and run

```bash
npx expo prebuild --platform android --no-install --no-clean
npx expo run:android            # phone connected, USB debugging on
adb logcat -s SukoonA11y        # native log
```

## 4. Test checklist

**Accounts** (`google-services.json` in the repo root; Email/Password and Anonymous sign-in on in Firebase):
- **Create account:** a new email and a password of 8 or more characters goes straight to setup, with no email step. The user appears under Authentication, then Users, in the Firebase console, and finishing setup writes the `users/{uid}` document in Firestore.
- **Continue as a guest:** goes straight to setup. If it says "Guest mode is switched off right now", turn on the Anonymous provider in Firebase Authentication.
- **Save your progress** (guest, Settings, Account): add an email and password. Settings now shows the email, and the plans and streak are still there (same user id).
- **Log in on a second phone or after a reinstall:** goals and answers come back, then only the phone steps that still need you.
- **Log out and back in on the same phone** (everything allowed, model downloaded, all apps on): no setup screen at all, straight to Today. Today's ticks, earlier days, the streak, the verse choice and the Health Connect toggles in Settings are as they were.
- **One thing missing** (for example usage access turned off, or TikTok switched off): only that step shows.
- **Breaks:** play two breaks, log out and back in (or log in on another phone): the levels and "Your recent breaks" are the same.
- **Verse on another phone:** answer the verse question on one phone, then log in on another: no verse question, and verses show (or not) as chosen.
- **Log out offline:** it stays signed in and says the progress could not be saved.
- **Errors:** a wrong password, an email that already has an account, and flight mode each show a plain message. A guest is never signed out by one.
- **Log out:** back to Welcome, the downloaded model stays. **Delete account:** the user and their documents under `users/{uid}` are gone in Firebase. If it says to log in again, the login was too old: log in and retry.

**Setup flow:** Welcome (Create account, I have an account, or Continue as a guest), then Goals, Baseline, Readiness, the optional verse step, Permissions, Model (Gemini Nano), then Apps.
- **Questionnaire:** Baseline and Readiness have no skip. Continue stays off until every question is answered.
- **Model (Gemini Nano):**
  - On a phone with Gemini Nano, the button asks Android to download it and progress moves. Android owns the download, so there is no pause or delete.
  - On a phone without it, the step says "Rules mode on this phone" and Continue works.
  - "Continue without it" puts the app in rules mode.
- **Permissions:** Accessibility, Usage access, Health Connect, Notifications, Background.
- **Samsung:** after every new install, switch the accessibility service off and on again (screenshot permission only applies after that).

**Capture** (logcat `SukoonA11y`):
- Open Instagram: you get `session start` and the camel badge appears. Scroll: a tick every 1 s. Stop scrolling: `idle` after about 4 s.
- Press Home: `session stop` and the badge disappears. Return: the session starts again.
- Lock the screen: `session stop reason=screen off`.
- Turn TikTok off in the app: no badge and no rows for TikTok.
- Swipe Sukoon away from recents and scroll Reels for 2 minutes. Reopen: the new reels are in the Capture tab.
- Screenshots fail: the Capture tab shows the error code in words.
- With Gemini Nano selected, scroll Reels in Instagram, then open Sukoon: rows that were waiting get their Gemini Nano label (`classified by gemini-nano`) and stay on their rules label until then.
- Each reel row shows a category and `classified by` (`rules` or `gemini-nano`).

**Today and streaks:**
- Mark an action done: the streak strip fills today and the count goes up.
- Notifications: set the phone clock to 21:29 with today not done. The "at risk" notification shows the camel. Mark an action done and the pending ones are cancelled. Reboot the phone: they are scheduled again.
- Miss a day with a freeze: the streak is kept and the day shows rose. Miss with no freeze: a repair banner shows, and one action within 2 days restores the streak.

**Insights:** minutes per app should be within a few minutes of Digital Wellbeing. Content categories, steps and sleep come from Health Connect; enter test data in the Health Connect app.

**Steps:** Sukoon only sees steps another app shares with Health Connect.
- **Samsung phones:** in Health Connect, open App permissions, then Samsung Health, and allow Steps. Open Samsung Health once so it shares them. Check with `adb shell dumpsys package com.sec.android.app.shealth | grep WRITE_STEPS` (it should say `granted=true`).
- Today's Steps tile, Insights and the step tasks then show the same number as Samsung Health, after a pull to refresh or reopening the app.
- A plan task with a steps target shows "150 of 1,500 steps" under it and ticks itself once reached. A screen time limit ("under 7 hours") ticks the next time the app opens after its day ends, if the day stayed under.
- With nothing shared for 3 days, the tile reads "No reading" with "No app is sharing steps", and tapping it opens Health Connect.

**Quran verse** (Settings, Daily Quran verse on):
- Tap the verse on Today: the verse screen opens and the recitation starts. The ayah being recited is brighter than the others; with a basmala, it plays first.
- Pause, play, back 5 s and forward 5 s work, also across ayat. Drag the bar: it moves there. At the end the button replays from the start.
- Phone on silent or vibrate: it opens paused with a note; play works.
- Press Home while it plays: it pauses. Close the screen: the sound stops.
- After Breathe or Stretch, tap the verse: the same screen, and back returns to the result.
- `node scripts/make-recitations.mjs --check` passes.

**Streak card:**
- It always shows "N of 2 freezes". "Learn more" (top right) and the freeze chip (top left) both open "How your streak works".
- The sheet's "Your streak now" matches the card: with no streak, start today; when running, the freezes and days to the next one; when paused (a missed day, no freeze), by which day one task brings it back.
- Android back, the dimmed area and Got it each close it.

**Breaks:**
- Every break opens its intro first: steps to play, this round's goal and the studies. Not now stores nothing; Start starts the clock.
- Find Suki: every hidden thing has a dark outline and can be spotted on the sand and in the sky.
- Oasis Blocks: open squares, sand and placed blocks are easy to tell apart.

**Offline:**
- Airplane mode: the app opens with the cached or starter plan, with no spinner hanging longer than 15 s.
- Back online: it syncs again by itself.

**Firebase** (optional; no `google-services.json` means offline):
1. Put `google-services.json` in the repo root, set up Authentication, Firestore (`firebase deploy --only firestore`), Firebase AI Logic and App Check as in the README, then rebuild.
2. Today shows a Gemini plan. If Gemini fails, it shows the fallback plan.
3. Check that another user cannot read your `users/{uid}` documents (the rules allow only the owner).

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
| C2 | Skim threshold | Swipe twice with about 0.5 s between, then twice with about 1.5 s between | Under 1 s is skimmed (counted, no model); 1 s and over is watched and has at least one screenshot | Not yet run with the 1 s threshold (passed at the earlier 1.5 s) |
| C3 | TikTok Lite count | 3 swipes | One row per video; the app's AI label is caught without the model | Pass: 4 counted |
| C4 | Instagram Reels | Reels tab, 3 swipes | One row per reel; ads stored, not counted | Pass: Mashreq ad not counted |
| C5 | Instagram home feed | Scroll the feed and stories | Photos, carousels and stories not counted | Pass (earlier build) |
| C6 | Instagram Lite | Reels tab, 3 swipes | Reels counted, home feed (no text) not | Pass: 4 counted |
| C7 | YouTube Shorts | Shorts feed, 3 swipes | Shorts and live streams counted, image posts and loading screens not, ads not counted | Pass: MrBeast "Sponsored" not counted, loading screen not counted |
| C8 | Rewatch | Watch a reel, leave the app, reopen it on the same reel. Once within 15 s, once after more than 15 s | Within 15 s: one row, its watch time is both parts together (log `reel resumed`). After 15 s: stored as "Seen again", not counted twice | Not yet run with resuming (the "Seen again" case passed on TikTok and Instagram) |
| C8b | Slow caption | Swipe to a reel whose caption loads late, watch about 2 s | One row with the whole watch time, not skimmed | Not yet run |
| C9 | Interruption | A permission dialog or the notification shade covers the app | Capture pauses, then resumes; the same video is not counted again | Pass |
| C10 | Removed from recents | Swipe Sukoon away, scroll Reels | Capture keeps running (badge shows) | Pass (earlier build; recents would not open through the phone's third-party launcher this time) |
| C11 | Restart with a model backlog | Scroll, then restart the service (reinstall, or kill the process on a test build) | `model queue recovered: N waiting, N queued again`, then each is labelled | Pass: 3 recovered after reinstall; 4 on the test build |
| C12 | Crash during a model call | Test build: kill the process during a call, then again during the retry | `model_running`, then `model_retry`, then `model_failed`; no loop | Pass (test build) |
| C13 | Live counts | Watch videos with Sukoon's Feed tab open afterwards | Feed number matches the log without reopening | Pass: every check matched exactly |
| C14 | Daily limit | Pass the daily limit | One notification "You reached your daily limit" | Pass |
| C15 | Model labels | Watch a few videos over 1 s with Gemini Nano selected, then open Sukoon | Each is labelled brainrot and AI-made or not once Sukoon is open; Model results on Capture shows the time per video | Not yet run with Gemini Nano (earlier passes were with models the app no longer uses) |

Known limits:
- **YouTube:** it sends no scroll events, so a new Short is noticed from its text 1 to 2 s after the swipe.
- **Restarts:** the reel on screen during a service restart loses the seconds before the restart; it is still counted once.

## 6. Automated tests

- `npx tsc --noEmit`, then `npx jest`.
- `cd android && ./gradlew :accessibility-reader:testDebugUnitTest`:
  - `VideoTextTest`: short-video markers per app, Instagram Lite, ads, interface text.
  - `ReelKeysTest`: reel keys, boundaries after swipes, a caption still loading, rewatch window, the recent list surviving a restart.
  - `ModelAnswerTest`: the AI guess guard.
  - `NanoPromptTest`: Gemini Nano's prompt and how its two-line answer is read.
  - `TriageSignalsTest`: AI labels, AI tools, brainrot tags.
- **Model tests:** `EvalReceiver` (section 3.12 of ARCHITECTURE.md) scores labelled cases with Gemini Nano on a phone.
- **Real captions:** `TriageSignalsTest` also runs on real captures through the `TRIAGE_SAMPLES` environment variable. Keep those files local and never commit them.

## Before any release build

- Remove `usesCleartextTraffic: true` from `app.json`. It was added for the local model download server, which no longer exists.
- Choose App Check for the build: Play Integrity for a Google Play build, or `APP_CHECK_DEBUG=true` with a registered debug token for a sideloaded APK. Never commit the token.
- Deploy `firestore.rules` (`firebase deploy --only firestore`).
