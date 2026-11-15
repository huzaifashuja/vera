# Sukoon

An Android app for keeping small healthy habits, built with React Native, Expo SDK 58 and a Kotlin accessibility module. There is no iOS code yet.

## Prerequisites

- Node.js 22.13 or newer
- Android Studio with the Android SDK (`compileSdk` 37, build tools 37.0.0)
- A JDK supported by React Native 0.88 ([setup guide](https://reactnative.dev/docs/set-up-your-environment))
- `ANDROID_HOME` pointing at your SDK, or `sdk.dir` set in `android/local.properties`
- An Android phone with USB debugging on, and `adb` on your `PATH`

Expo Go cannot run this app because it has custom native code. Use a build from the commands below.

**On Windows**, the first build needs long paths turned on and CMake 3.31 or newer. See [docs/TESTING.md](docs/TESTING.md#1-one-time-computer-setup-windows). Use `.\gradlew` wherever this file says `./gradlew`.

## Set up

```bash
npm install
cp .env.example .env
npx expo prebuild --platform android --no-install --no-clean
```

`android/` is generated and git-ignored, so a fresh clone needs the prebuild step. Run it again after changing `app.json`, `app.config.ts` or anything in `plugins/`. Keep `--no-clean`, because a clean prebuild deletes `android/local.properties`.

All configuration lives in `.env`. With the Supabase keys left empty, the app runs offline with its starter plan.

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
adb logcat -s SukoonA11y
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
- Leave `MODEL_URL` empty for anything you share. The app asks the `model-url` edge function for download links, so no token or private link is built into the APK.

### Debug APK

```bash
cd android && ./gradlew assembleDebug && cd ..
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:8081 tcp:8081
npm start
```

A debug APK loads its JS from Metro, so it needs `npm start` running and the phone connected.

## Optional services

### On-device model

Sukoon uses one model, SmolVLM2, on the phone. Phones that cannot run it (under about 6 GB of memory, or a CPU the llama.cpp build does not support) sort videos with rules. Pick SmolVLM2 or Rules on the **Capture** tab; **Model results** there shows SmolVLM2's labels and timings.

| Classifier | Runtime | Download |
|---|---|---|
| SmolVLM2 (default in onboarding) | llama.cpp, compiled into the app | Two GGUF files, about 2.8 GB. Links come from the `model-url` edge function (Supabase secrets `SMOLVLM_LM_URL`, `SMOLVLM_MMPROJ_URL`) |
| Rules | None | Nothing |

The first native build downloads a pinned copy of llama.cpp and compiles it, which takes several minutes.

To serve the SmolVLM2 files over USB in development instead, put both GGUF files in `models/`, set `MODEL_URL=http://localhost:8000/` and run:

```bash
npm run model:serve
```

### Cloud: accounts and plans (Supabase and Gemini)

You need the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) and Docker. Put `GEMINI_API_KEY` in `.env`.

```bash
supabase start
supabase db reset
npm run functions:serve
```

Then set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `.env` and rebuild the app.

With Supabase keys set, the app starts at Welcome: **Create account** (email and password, ready at once with no confirmation email), **I have an account**, or **Continue as a guest**. A guest can add an email later in Settings and keeps their data. On the hosted project, keep Confirm email off and Anonymous sign-ins on (Authentication in the dashboard).

To set up your hosted project:

```bash
supabase db push
supabase functions deploy generate-plan model-url delete-account
supabase secrets set GEMINI_API_KEY=... SMOLVLM_LM_URL=... SMOLVLM_MMPROJ_URL=...
```

See [supabase/README.md](supabase/README.md) for every setting and secret.

## Checks

```bash
npm run typecheck
npm test
cd android && ./gradlew :accessibility-reader:testDebugUnitTest && cd ..
```

## More docs

- [docs/TESTING.md](docs/TESTING.md): on-phone test checklist
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the app works
- [docs/MODEL_TESTING_GUIDE.md](docs/MODEL_TESTING_GUIDE.md): comparing on-device models
