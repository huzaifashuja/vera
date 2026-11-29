# Vera

Vera helps people take back their attention from short-video feeds. Gemini Nano sorts what you watch on your phone, privately; cloud Gemini turns only your daily numbers into a small, kind plan; and Lumi, a coaching agent, helps you follow through. Built for #BuildHybridAI with Firebase AI Logic. The submission text is in [docs/SUBMISSION.md](docs/SUBMISSION.md).

An Android app built with React Native, Expo SDK 58 and a Kotlin accessibility module. There is no iOS code yet.

## Try it (judges and testers)

1. Install the APK from the [GitHub Release](https://github.com/huzaifashuja/vera/releases/latest) on an Android 8+ phone. With Gemini Nano (Pixel 10 or Galaxy S25 family, AICore developer preview on) the on-device parts use Nano; elsewhere they fall back to rules and written replies, never to the cloud.
2. Open Vera and tap **Continue as a guest**. No login is needed.
3. Allow the accessibility service and usage access, scroll Instagram Reels, YouTube Shorts or TikTok for a minute, then come back to Vera and talk to Lumi.

## Prerequisites

- Node.js 22.13 or newer
- Android Studio with the Android SDK (`compileSdk` 37, build tools 37.0.0)
- A JDK supported by React Native 0.88 ([setup guide](https://reactnative.dev/docs/set-up-your-environment))
- `ANDROID_HOME` pointing at your SDK, or `sdk.dir` set in `android/local.properties`
- An Android phone with USB debugging on, and `adb` on your `PATH`

Expo Go cannot run this app because it has custom native code. Use a build from the commands below.

**On Windows**, the first build needs long paths turned on and CMake 3.31 or newer, because other native libraries generate very long file paths. The model no longer needs either (llama.cpp is gone). See [docs/TESTING.md](docs/TESTING.md#1-one-time-computer-setup-windows). Use `.\gradlew` wherever this file says `./gradlew`.

## Set up

```bash
npm install
cp .env.example .env
# put your google-services.json in the repo root first (see Firebase setup below)
npx expo prebuild --platform android --no-install --no-clean
```

`android/` is generated and git-ignored, so a fresh clone needs the prebuild step. Run it again after changing `app.json`, `app.config.ts` or anything in `plugins/`. Keep `--no-clean`, because a clean prebuild deletes `android/local.properties`.

All configuration lives in `.env`. Without a `google-services.json` at build time, the app runs offline with its starter plan and has no accounts.

## Build and run

With the phone connected:

```bash
npx expo run:android
```

This builds the debug app, installs it and starts Metro. After that, if you only changed JS or TS, you can skip the native build:

```bash
npm start
```

If you edit `.env`, restart with `npx expo start -c` or rebuild.

To see the native capture logs:

```bash
adb logcat -s VeraA11y
```

## Make an APK

Run these from the repo root. Values from `.env` are built into the APK, so set it first.

### Release APK (to share or install)

The JS is bundled inside, so it runs without a computer.

```bash
cd android && ./gradlew assembleRelease && cd ..
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

For a smaller, faster build for modern phones, limit it to one architecture:

```bash
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a && cd ..
```

The APK is at `android/app/build/outputs/apk/release/app-release.apk`.

The release build is signed with your own key when `SUKOON_UPLOAD_STORE_FILE` and its passwords are set in `~/.gradle/gradle.properties`, and with the debug key otherwise (fine for sideloading and testing, not for the Play Store). See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), section 7a.

Before a build you hand to real users:

- Remove `usesCleartextTraffic: true` from `app.json`, then run prebuild again.
- For a build you sideload to other people (the judges), set `APP_CHECK_DEBUG=true` and `APP_CHECK_DEBUG_TOKEN` in `.env`, and register that token in the Firebase console (see Firebase setup). A sideloaded APK cannot pass Play Integrity. Never commit the token.

### Debug APK

```bash
cd android && ./gradlew assembleDebug && cd ..
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:8081 tcp:8081
npm start
```

A debug APK loads its JS from Metro, so it needs `npm start` running and the phone connected.

## Firebase setup

Accounts, saved data, the daily plan and App Check all use one Firebase project. Each developer makes their own.

1. In the [Firebase console](https://console.firebase.google.com), create a project.
2. Add an Android app with the package name `com.resumepoc.app`.
3. Download `google-services.json` and put it in the repo root. It is git-ignored, so it is never committed. Without it the build has no Firebase and the app runs offline.
4. Authentication: turn on the **Email/Password** and **Anonymous** sign-in providers (guest mode needs Anonymous).
5. Firestore: create a database, then deploy the rules from this repo:
   ```bash
   firebase deploy --only firestore
   ```
   This publishes [firestore.rules](firestore.rules) and [firestore.indexes.json](firestore.indexes.json) (see [firebase.json](firebase.json)). The rules let each user read and write only `users/{their uid}` and what is under it, and nothing else.
6. Firebase AI Logic: open it in the console and choose the **Gemini Developer API**. The Gemini key stays inside Firebase, so it is not in the app or in `.env`.
7. App Check: register the Android app with **Play Integrity** for builds from Google Play. A build installed from an APK (development, or the judges' build) cannot pass Play Integrity, so it uses the **debug provider**: add a debug token under App Check, Manage debug tokens, and put the same value in `APP_CHECK_DEBUG_TOKEN` in `.env`. Debug builds use the debug provider on their own; a release APK also needs `APP_CHECK_DEBUG=true`. Firebase AI Logic refuses calls without a valid App Check token.
8. Lumi's knowledge base (needs the Blaze plan; without it Lumi uses the library built into the app): enable the Vertex AI API (shown as Agent Platform API) in the Google Cloud console, then
   ```bash
   firebase functions:secrets:set KB_ADMIN_KEY   # the same value as KB_ADMIN_KEY in .env
   firebase deploy --only functions,firestore
   npm run kb:upload
   ```
   See [docs/KNOWLEDGE.md](docs/KNOWLEDGE.md).
9. Build and run:
   ```bash
   npx expo prebuild --platform android --no-clean
   npx expo run:android
   ```

`plugins/withKotlinMetadataSkip.js` is applied at prebuild. Firebase's current Android libraries are built with Kotlin 2.4, which is newer than the Kotlin this Expo SDK compiles with, so the plugin skips Kotlin's metadata version check. Remove it once Expo moves to Kotlin 2.4 or newer.

Data layout in Firestore: `users/{uid}` (the profile), and under it `daily_aggregates/{day}`, `plans/{day}`, `user_actions/{id}` and `break_sessions/{id}`. A guest is an anonymous user; adding an email links it to the same user (`linkWithCredential`, in `src/auth`), so the data stays. Delete account runs on the phone: it deletes the user's documents, then the user. There is no email confirmation step. The only server code is the knowledge base (`functions/`: `kbSearch` and `kbUpsert`); its collections `kb_docs` and `kb_chunks` are closed to the app.

## Remote Config

`src/firebase/remoteConfig.ts` reads optional parameters from the Firebase console at start, over the `.env` defaults: `nudges_enabled`, `nudge_max_per_day`, `nudge_cooldown_min`, `nudge_low_mood_min`, `nudge_rage_bait_min`, `nudge_doom_news_min`, `nudge_comparison_min`, `nudge_distress_videos`, `nudge_long_session_min`, `nudge_late_night_min`, `model_queue_max`, `model_frames`, `nano_preview`, `gemini_model`, `sort_every_videos`, `sort_max_per_day`, `sort_notice_min` and `kb_cloud` (Lumi's knowledge base on or off). A missing or invalid value keeps the default. The brainrot limit is not among them: the daily plan sets it per user.

## How Vera uses Firebase AI Logic

Vera splits its AI calls on purpose, so that what someone watches, and how someone feels, never leaves the phone.

| | Labelling videos | The daily plan |
|---|---|---|
| Model | Gemini Nano, on the phone | Cloud Gemini |
| Mode | `ONLY_ON_DEVICE` | Gemini Developer API (`GoogleAIBackend`) |
| Sees | One video's caption, on-screen text and up to four screenshots (one 2x2 grid) | Daily totals and allowlisted setup answers only |
| Code | [NanoClassifier.kt](modules/accessibility-reader/android/src/main/java/expo/modules/accessibilityreader/NanoClassifier.kt) | [src/plan/ai/generatePlan.ts](src/plan/ai/generatePlan.ts) |

**Videos, on the phone only.** Gemini Nano runs through Firebase AI Logic in `ONLY_ON_DEVICE` mode, with no cloud fallback. The code also checks that each answer's `inferenceSource` is `ON_DEVICE` and throws the answer away otherwise. Phones without Nano label videos with keyword rules instead. Two things to know:
- Android only runs on-device inference while Vera is in the foreground. Videos captured in other apps keep their instant rules label, stay marked queued, and are labelled when the user opens Vera. Their screenshots (up to four, sent as one 2x2 grid image, since Nano takes a single image) wait for that pass in Vera's private storage and are deleted once the video is labelled, or after 24 hours.
- By default the app asks for Gemini Nano 4 (`OnDeviceModelOption.PREVIEW`), which needs the phone enrolled in the AICore developer preview. Android (AICore) downloads and stores the model, so the app has no pause or delete for it.

**The daily plan, in the cloud.** Once a day the app asks cloud Gemini, through `@react-native-firebase/ai`, for three to five small actions and the check-in limits. The request carries only daily totals (minutes per topic and app, health numbers, habit counts) and the setup answers the app allows. It never carries captions, text read from the screen, screenshots or anything about heavy-topic videos. The planning logic (features, progression, validation, prompt, evidence guidelines, limits, model chain) is in `src/plan/ai/` and used to be a server function.

**Lumi, the coaching agent.** An on-phone router decides where each message is answered. Crisis messages get a fixed, caring safety reply on the phone with one tap to the user's trusted contact, 112 (Europe) or a crisis line directory. Feelings are answered by Gemini Nano on the phone only. Coaching questions go to cloud Gemini with function calling over Vera's own data (usage, plan, streak, limits, breaks, a verified research library and a guide to the app); any change waits for the user's tap. Lumi only talks about Vera's domain and has no web access. See [docs/AGENT.md](docs/AGENT.md).

**Lumi's knowledge base, Firestore vector search.** Science and how-Vera-works questions are answered only from Vera's knowledge base: verified studies (each with a doi.org link), app topics and the team's own guides. The `kbSearch` Cloud Function embeds the question with `gemini-embedding-001` (Vertex AI) and runs a Firestore vector search; only the question is sent. New articles are markdown files in `knowledge/articles`, uploaded with `npm run kb:upload`. If the search is off or unreachable, Lumi uses the same library built into the app. See [docs/KNOWLEDGE.md](docs/KNOWLEDGE.md).

**Why the split.** Video content is the most private thing Vera sees, so only the model on the phone ever handles it. The plan needs nothing but numbers, so a stronger cloud model is fine there. App Check ([src/firebase/init.ts](src/firebase/init.ts)) guards every Firebase AI Logic call from the app.

## Checks

```bash
npm run typecheck
npm test
cd functions && npm test && cd ..
cd android && ./gradlew :accessibility-reader:testDebugUnitTest && cd ..
```

## More docs

- [docs/SUBMISSION.md](docs/SUBMISSION.md): hackathon description and judging notes
- [docs/AGENT.md](docs/AGENT.md): how Lumi works
- [docs/TESTING.md](docs/TESTING.md): on-phone test checklist
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the app works
- [docs/KNOWLEDGE.md](docs/KNOWLEDGE.md): Lumi's knowledge base and how to add articles
- [docs/RESEARCH.md](docs/RESEARCH.md): the verified studies the app cites

## License

Apache License 2.0, see [LICENSE](LICENSE). The Quran verse text comes from the Tanzil Project (tanzil.net, credited in the app) and the English translation by Marmaduke Pickthall (1930, public domain).
