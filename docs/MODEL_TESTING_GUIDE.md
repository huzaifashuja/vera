# Testing the on-device model: SmolVLM2

This guide is for team members who want to test Sukoon's on-device model, SmolVLM2, on their own phone or PC. It covers:
- what to download;
- how to collect test videos;
- how to run the model;
- how to score the results.

SmolVLM2 gets **screenshots of the video plus its text** (caption, hashtags, song, on-screen text). It answers two questions: is the video **brainrot**, and is it **AI-generated**. Phones that cannot run it sort videos with keyword rules instead.

| Model | Files | Runs through | Where to get it |
|---|---|---|---|
| **SmolVLM2 2.2B** (our customized model) | `SmolVLM2-2.2B-Instruct-Q8_0.gguf` (1.9 GB) + `SmolVLM2-2.2B-Instruct-mmproj-F16.gguf` (0.9 GB) | llama.cpp (inside the app, or `llama-server` for these scripts) | **Private.** Ask Huzaifa for both files. Do not upload them anywhere. |

Design notes for SmolVLM2: [VISION.md](VISION.md).

The app runs SmolVLM2 itself: pick it on the Capture tab and read the labels and timings under **Model results**. This guide covers the separate command-line scripts, which score labelled screenshots for accuracy.

## Privacy rules

Read these before you start.

- **Never commit test data.** That means screenshots, screen recordings, captions, Sukoon's database (`sukoon.db`), eval results with captions in them, or anything else captured from your feed. They show other people's posts and your own account.
- **Keep everything under `tools/model-eval/data/`** (git-ignored) or outside the project folder.
- **Never commit model files.** `models/` is git-ignored. Don't share the SmolVLM2 files outside the team.
- **Never commit `.env`.** It holds API keys.
- **When you're done,** delete the test copies from your phone (step 6).

## What you need

- The repo, set up as in [TESTING.md](TESTING.md) section 1: Node, Android SDK with NDK 27 and CMake 3.31, Windows long paths on.
- An Android phone with **6 GB of RAM or more** and USB debugging on, connected with `adb`.
- Python 3, for the scoring scripts. Only the standard library is used.
- On Git Bash for Windows, run this first in every terminal, or `adb` paths like `/data/local/tmp` break:
  ```sh
  export MSYS_NO_PATHCONV=1
  ```

## 1. Set up `.env`

```sh
cp .env.example .env
```

The defaults already send up to 3 screenshots per video (`MODEL_FRAMES=3`) and ask the two questions (`SMOLVLM_QUESTIONS=two`).

## 2. Get SmolVLM2 and llama.cpp

1. Get the two SmolVLM2 files from Huzaifa and put them in `models/`, named exactly as in the table above.
2. Get llama.cpp, the open-source program that runs SmolVLM2: https://github.com/ggml-org/llama.cpp
   - **PC:** download the prebuilt release for your system from its Releases page (Windows: `llama-bNNNNN-bin-win-cpu-x64.zip`) and unzip it outside the project folder.
   - **Phone:** build `llama-server` for Android once, from a llama.cpp checkout outside the project:
     ```sh
     git clone --depth 1 https://github.com/ggml-org/llama.cpp ../llama.cpp
     cmake -S ../llama.cpp -B ../llama.cpp/build-android -G Ninja \
       -DCMAKE_TOOLCHAIN_FILE=$ANDROID_HOME/ndk/27.1.12297006/build/cmake/android.toolchain.cmake \
       -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-28 -DCMAKE_BUILD_TYPE=Release \
       -DBUILD_SHARED_LIBS=OFF -DGGML_OPENMP=OFF -DGGML_NATIVE=OFF \
       -DGGML_CPU_ARM_ARCH=armv8.2-a+dotprod+fp16 -DLLAMA_CURL=OFF -DLLAMA_BUILD_SERVER=ON
     cmake --build ../llama.cpp/build-android --target llama-server -j 8
     ```
     If `cmake` isn't on your path, use `$ANDROID_HOME/cmake/3.31.6/bin/cmake` and add `-DCMAKE_MAKE_PROGRAM=$ANDROID_HOME/cmake/3.31.6/bin/ninja.exe`.

## 3. Install the Sukoon test build on the phone (optional)

Only needed to try SmolVLM2 inside the app. The scripts below run `llama-server` on their own and do not need it.

```sh
cd android && ./gradlew assembleRelease -PsukoonDebuggable=true -PreactNativeArchitectures=arm64-v8a && cd ..
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

The test build is debuggable. Don't share it; share the normal release APK instead. Then on the phone:
1. Open Sukoon once.
2. Turn on its service in **Settings → Accessibility → Sukoon**.
3. Allow the screenshot permission it asks for.
4. Pick SmolVLM2 on the Capture tab. To load the files over USB instead of the download, see [TESTING.md](TESTING.md) section 2.

## 4. Collect test videos (stay local)

About 10 videos is enough for a quick check. Mix normal videos, brainrot and AI-generated ones.

1. Make the local folder:
   ```sh
   mkdir -p tools/model-eval/data
   ```
2. Open TikTok, Instagram Reels or YouTube Shorts on the phone. For positives, search for "italian brainrot" or "ai generated video".
3. After each swipe, take a screenshot. Swipe from the middle of the video so you don't tap a button:
   ```sh
   adb shell input swipe 360 1000 360 200 350; sleep 1; adb exec-out screencap -p > tools/model-eval/data/v1.png
   ```
   The numbers are for a 720 × 1600 screen. Scale them for yours.
4. Shrink the screenshots to 384 px, the size the model gets. On Windows:
   ```powershell
   powershell -ExecutionPolicy Bypass -File tools\model-eval\resize_384.ps1 tools\model-eval\data
   ```
   The bar sizes are for a 720 × 1600 screen. Pass `-Top` and `-Bottom` for other phones.
5. Write `tools/model-eval/data/cases.jsonl`, one line per video, like [cases.example.jsonl](../tools/model-eval/cases.example.jsonl):
   ```json
   {"id": "v1", "image": "tools/model-eval/data/v1.jpg", "text": "creator / caption #hashtags", "brainrot": 1, "ai": 1}
   ```
   - `text`: the caption and hashtags shown on the video. To test the hard case, leave out giveaways like the "AI-generated" label, #ai, #brainrot and character names. Sukoon's signals already catch those without a model.
   - `brainrot` and `ai`: your own judgement from the screenshot, `1` or `0`. Use `"ai": null` if unsure; the case is then left out of the AI score.

## 5. Run SmolVLM2

Close Sukoon's own SmolVLM2 first (pick Rules on the Capture tab) if the app is installed: two copies don't fit in a phone's memory.

### SmolVLM2 on the phone

The first answer takes about 1 minute to load, then about 1 to 2 minutes per video:
```sh
tools/model-eval/run_smol_phone.sh start ../llama.cpp/build-android/bin models
python -I tools/model-eval/smol_eval.py tools/model-eval/data/cases.jsonl tools/model-eval/data/smol_phone.jsonl --port 8091 --two
tools/model-eval/run_smol_phone.sh stop
```

### SmolVLM2 on a PC

Optional. Much faster, so useful for checking accuracy on more videos. Start the server in one terminal, from the unzipped llama.cpp folder:
```sh
llama-server -m models/SmolVLM2-2.2B-Instruct-Q8_0.gguf --mmproj models/SmolVLM2-2.2B-Instruct-mmproj-F16.gguf \
  --image-max-tokens 48 --port 8090 -c 4096 --temp 0
```
Score the cases in a second terminal:
```sh
python -I tools/model-eval/smol_eval.py tools/model-eval/data/cases.jsonl tools/model-eval/data/smol_pc.jsonl
```

Options and settings:
- **`--image-max-tokens 48`** is required. Without it llama.cpp enlarges the screenshot to 1536 px and encodes 9 pieces: about 10 minutes per video on a phone.
- **`--two`** asks only the brainrot and AI questions. Without it, `smol_eval.py` also asks the visual questions from VISION.md and reports `rot_signal`.
- **`--no-image`** sends text only, to see what the screenshot adds.
- **Don't use** `tools/model-eval/llama-cpp-overview-only.patch`. It makes SmolVLM2 faster on a phone, but it lost most of its accuracy in our test.

## 6. Score, then clean up

```sh
python -I tools/model-eval/compare.py tools/model-eval/data/cases.jsonl \
  tools/model-eval/data/smol_phone.jsonl tools/model-eval/data/smol_pc.jsonl
```

You get each video side by side, then per result file:
- brainrot and AI accuracy;
- how many it caught, and its false alarms;
- the median time per video.

SmolVLM2 probabilities of 0.5 and above count as yes.

Clean the phone when you're done:
```sh
tools/model-eval/run_smol_phone.sh stop                      # SmolVLM2 copy and server
adb shell "run-as com.resumepoc.app rm -rf files/eval_images files/eval_cases.jsonl files/eval.jsonl files/eval.done"
adb uninstall com.resumepoc.app                               # optional: removes the app, its model files and all captured data
```

Delete `tools/model-eval/data/` when you no longer need it. It's never committed, but it holds other people's posts.

## Results so far

Phone: Realme RMX3930 (Unisoc UMS9230H, 6 GB RAM), 2026-11-08. Giveaways were removed from the text. These runs compared SmolVLM2 with Gemma 3n, which the app no longer uses; the Gemma numbers are kept for history only.

| | Gemma 3n, phone (6 videos, removed since) | SmolVLM2, phone (6 videos)* | SmolVLM2, PC (32 videos) |
|---|---|---|---|
| Brainrot | 4/6, caught 3/3 | 3/6, caught 0/3 | 25/32, caught 16/17 |
| AI-generated | 4/6, caught 1/3 | 3/6, caught 0/3 | 21/29, caught 13/20 |
| Time per video | about 53 s | about 73 s | about 7.5 s |

\*Run with the overview-only patch, which probably cost its accuracy. Re-run without it; expect about 130 s per video.

Other findings:
- **SmolVLM2 Q8 (2.8 GB)** swaps on a phone with about 2.3 GB free.
- **An older text-only model** (Gemma 3 1B, removed since) caught 0 of 17 brainrot and 1 of 20 AI videos. That's why Sukoon sends screenshots.
