# Sukoon: how it works

Sukoon helps people keep small healthy habits. It notices what they watch on Instagram Reels, YouTube Shorts and TikTok, keeps a Duolingo-style daily streak of small actions, and nudges gently when scrolling turns heavy or endless. Everything about the videos themselves stays on the phone. Only daily totals go to the cloud, where Gemini writes the next day's plan.

AI is used in two places with very different jobs:

| | On-device classifier (SmolVLM2 or Gemma 3n) | Gemini (in the cloud) |
|---|---|---|
| Job | Label each video: brainrot and AI-generated | Write today's 3 to 5 small actions |
| Runs | On the phone, after each video that needs it | In a Supabase Edge Function, once a day |
| Sees | One video's text and up to 3 screenshots | Daily numbers and setup answers |
| Never sees | Anything from other apps | Captions, screenshots, app content, accounts |

The user chooses the on-device classifier on the Capture screen (Settings, then **Capture and model**): SmolVLM2, Gemma 3n, or keyword Rules with no model. Section 3 explains each one from input to output.

## 1. The whole system

```mermaid
flowchart TD
  subgraph Phone["Phone (Android)"]
    A11y["Accessibility service<br/>sees which app is in front"]
    Session["Capture session<br/>every 1 s while scrolling"]
    Shot["Screenshot, 512 px, in memory<br/>+ ML Kit OCR"]
    Filter{"Is it a video or a picture post?<br/>(not a login, menu, onboarding)"}
    Route{"Triage and the<br/>selected classifier"}
    Smol["SmolVLM2<br/>llama.cpp"]
    Gemma["Gemma 3n<br/>MediaPipe"]
    Rules["Instant signals only"]
    Store[("SQLite sukoon.db<br/>per video + daily totals")]
    Watch["Wellbeing watch<br/>session minutes, video count"]
    Notify["Notifications with the camel<br/>check-ins, limits, streak"]
    Box["Brainrot box<br/>over the feed"]
    App["Sukoon app<br/>Today, Insights, Feed, Settings"]
    HC["Health Connect<br/>steps, sleep, exercise"]
    Usage["Usage stats<br/>minutes and opens per app"]
  end
  subgraph Cloud["Cloud"]
    Supa[("Supabase<br/>daily_aggregates, plans")]
    Fn["Edge Function generate-plan"]
    Gemini["Gemini (free tier)"]
  end

  A11y --> Session --> Shot --> Filter
  Filter -- no --> Drop["Dropped, not counted"]
  Filter -- yes --> Route
  Route -- "SmolVLM2 selected and needed" --> Smol
  Route -- "Gemma selected and needed" --> Gemma
  Route -- otherwise --> Rules
  Smol --> Store
  Gemma --> Store
  Rules --> Store
  Store --> Watch --> Notify
  Watch --> Box
  Store --> App
  HC --> App
  Usage --> App
  App -- "daily totals only" --> Supa
  Supa --> Fn --> Gemini --> Fn --> Supa --> App
```

### The app at a glance

| Place | What it shows |
|---|---|
| Setup | Welcome, then Goals, Baseline, Readiness, Permissions, Model (SmolVLM2 download), Apps. Permissions come before the download so it can keep running in the background |
| Today | The daily plan, the user's goals as a row of chips under it (a check once a goal has a done action), one status message and compact tiles. A measurable task shows its progress, such as "3,200 of 5,000 steps", and a "Done automatically" chip once the app ticks it |
| Insights | One brainrot section: minutes of brainrot or AI-made videos per day this week, the session limit (and whether the plan set it) and how many brainrot boxes opened |
| Feed | One **Daily limits** section: the video limit and the screen time limit, plus the check-ins that apply in focus mode (brainrot, long session, late night) |
| Settings | Reminders, data and privacy. **Capture and model** opens the Capture screen: capture status, the classifier picker and recent captures. Its **Compare classifiers** row opens the Evals screen |

The look follows `CLAUDE.md`: the logo is the word سكون with a brass sukūn ring and a rose curve, and dark hero cards use soft brass and rose light with fine dune lines (`Aurora` in `ui/Atmosphere.tsx`) instead of the old star tile pattern.

## 2. One video, step by step

```mermaid
sequenceDiagram
  participant U as User scrolling Reels
  participant S as Accessibility service
  participant C as Capture session
  participant G as Selected model
  participant D as sukoon.db
  participant W as Wellbeing watch
  U->>S: Instagram comes to the front
  S->>C: start session (camel badge shows)
  loop every 1 s while scrolling
    C->>C: read caption text
    C->>C: from 1 s into a video, take a screenshot and OCR it
    C->>C: score the frame, keep the 3 best distinct ones
  end
  U->>C: swipes to the next video
  C->>S: previous video finished (texts, OCR, frames, watch time)
  S->>S: skip if not a video, label ads directly
  S->>D: store instant label, add minutes to daily totals
  S->>W: update session minutes and today's video count
  opt Triage says the model is needed
    S->>G: text + up to 3 screenshots
    G-->>S: brainrot and AI-generated flags
    S->>D: update the label and daily totals
    S->>S: frames deleted from memory
  end
  W-->>U: brainrot box, check-in or limit notification if a limit is crossed
```

### When screenshots are taken

- **Only** while Instagram, YouTube or TikTok is in front, that app's switch is on, and capture is not paused.
- **The accessibility service only hears from those three apps.** Its `packageNames` filter lists Instagram, YouTube and TikTok and their Lite apps, so no other app, such as a banking app, ever sends it events. Banking apps often refuse to open while a service can watch them. Because the service cannot see other apps open, it notices leaving by checking the window in front about once a second while a capture session runs (`FrontCheck.kt`). After 2 seconds in another app the session ends. The notification shade, the keyboard and Sukoon's own overlays do not count as leaving.
- **Every 1 second** while the user scrolls. Ticking pauses after 4 seconds with no scrolling and stops when they leave the app or lock the screen.
- **Never in a video's first 1 second** (`CaptureSession.FRAME_DELAY_MS`). A skipped video often costs no screenshot, and a frame taken mid-swipe can no longer land on the previous video. The quick read right after a swipe still reads the text, to find where one video ends.
- Each screenshot is shrunk to **512 px wide** and kept **in memory only**. OCR reads the text burned into the video.
- Each frame gets a score (`FramePick.kt`): more detail scores higher, on-screen text adds points, and blank frames (black, white, a fade) score lowest. Near-duplicates are skipped by image hash. A video keeps its **3 best distinct frames** across its whole time on screen, and they are sorted best first. Scoring took about 3 ms per frame on a Realme RMX3930.
- When the user moves to the next video, up to 3 best frames can go to the selected model together with the text. **Right after labelling they are deleted.** No screenshot is ever written to storage or uploaded.

## 3. On-device classification

This section follows one finished video from input to stored label. If you read only one part of this document to understand the on-device models, read this one.

### 3.1 The three modes

The user picks one mode on the Capture screen. The choice is stored in `sukoon_prefs`, so it keeps working when the app is closed. Onboarding selects SmolVLM2 if the user downloads a model, and Rules if they skip.

| | SmolVLM2-2.2B | Gemma 3n E2B | Rules |
|---|---|---|---|
| Runtime | llama.cpp with its `mtmd` vision library, compiled into the app and called through JNI | Google MediaPipe LLM Inference (`tasks-genai` 0.10.35) | None |
| Model files | Language model `SmolVLM2-2.2B-Instruct-Q8_0.gguf` (1.93 GB) and vision model `SmolVLM2-2.2B-Instruct-mmproj-F16.gguf` (0.87 GB) | `gemma-3n-e2b.task` (about 3.1 GB) | None |
| Sees the screenshot | Yes, up to `MODEL_FRAMES` (1 to 3), best first | Yes, up to `MODEL_FRAMES` (1 to 3), best first | No |
| Reads the text | Yes, up to 240 characters | Yes, up to 240 characters | Fixed word lists |
| Questions asked | 2 by default (brainrot, AI-made) | 2 in one prompt (brainrot, AI-made) | None |
| Raw output | Probability of each candidate first word | A short line of text such as `brainrot=no ai=no` | Matched signals |
| Runs on | CPU only | CPU by default; GPU is opt-in with `MODEL_BACKEND=gpu` | CPU, instantly |
| Needs | 64-bit ARM with dot-product and half-precision instructions (ARMv8.2), about 5.2 GB RAM or more | About 5.2 GB RAM or more | Nothing |

### 3.2 What is classified: two labels only

`Labels.FOCUS_TWO_LABELS` is `true`, so every video gets just two labels:

| Label | Values | Stored as |
|---|---|---|
| Brainrot | yes or no | `tone` is `brainrot` or `neutral` |
| AI-generated | yes, no or unknown | `ai_generated` is 1, 0 or empty |

A video that is brainrot **or** AI-generated counts toward the brainrot level (`Labels.isRot`), once even when both are true. Its minutes are kept per day as the `rot` flag, next to `ai_generated`.

**Neither model is asked about food, sleep, fitness or any other topic.** The `category` field is always `other`, and `confidence` stays at a fixed 0.5 that carries no meaning in this mode. The other tones (low mood, outrage, hard news and so on) are off too.

The older multi-class prompt, with seven categories and eight tones, is still in `GemmaClassifier.prompt()`. No live reel in Gemma mode uses it. It is only used by the adb developer tool `EvalReceiver` when run without a mode, and by the development-only `CLASSIFIER_MODE=computer` route. Setting `FOCUS_TWO_LABELS` to `false` brings back the keyword categories and tones, but the two-flag model prompts would need changing to bring back model-written categories.

### 3.3 The full path of one video

```mermaid
flowchart TD
  Capture["Capture session<br/>text, OCR, up to 3 screenshots in memory"]
  Finished["Video finished"]
  Skip{"Blank skim, not a video,<br/>ad, or seen again?"}
  Direct["Stored directly, no model"]
  Gates["Triage gates<br/>skimmed, seen before, clear signals"]
  Decided["Stored with an instant label"]
  Ask{"Worth asking, and is the<br/>selected model ready?"}
  Instant["Stored with an instant label<br/>row marked queued"]
  Queue["Model queue<br/>longest-watched first, at most 20"]
  Smol["SmolVLM2<br/>llama.cpp"]
  Gemma["Gemma 3n<br/>MediaPipe"]
  Flags["Brainrot and AI flags"]
  Relabel["Row and daily totals updated<br/>screenshots freed"]
  Log["Evals row"]

  Capture --> Finished --> Skip
  Skip -- yes --> Direct
  Skip -- no --> Gates
  Gates -- decided --> Decided --> Log
  Gates -- unknown --> Ask
  Ask -- no --> Decided
  Ask -- yes --> Instant --> Queue
  Queue -- SmolVLM2 selected --> Smol --> Flags
  Queue -- Gemma selected --> Gemma --> Flags
  Flags --> Relabel --> Log
```

### 3.4 Inputs, the same for both models

`CaptureSession` builds one `FinishedReel` per video:

| Input | Source | How it is limited |
|---|---|---|
| App text | Accessibility tree: caption, hashtags, song, creator | App buttons and duplicates removed by `VideoText.content` |
| On-screen text | ML Kit OCR of the screenshots | Same clean-up |
| Screenshots | Android screenshot API, shrunk to 512 px wide, starting 1 s into the video, then every 1 s | The 3 best distinct frames held in memory, best first, never written to storage. Both models get the first `MODEL_FRAMES` (default 3) |
| Watch time, swipes, visual cuts | Capture session | Used by the triage gates, not sent to a model |

The text the models get comes from `GemmaClassifier.flagsText`: cleaned text with lines joined by ` / `, cut to 240 characters, or `(no text)` when empty.

### 3.5 Triage: most videos never reach a model

Models are slow, so `AccessibilityReaderService` and `Triage.kt` apply these checks in order. Each video is stored and counted immediately, so counts, limits and check-ins stay live.

| Step | Rule | Result | Model? |
|---|---|---|---|
| Blank skim | Swiped past with nothing readable | Counted as skimmed | No |
| Not a video | Login, menus, story trays, home feed posts | Stored for review, not counted | No |
| Picture post | Instagram's "Reel by" label without the play label (a still-image reel), or a still picture with its own text between two swipes right after a video, in any of the three apps (`VideoText.isPictureInFeed`). Sheets and prompts such as "Not interested" are excluded | Counted as a video and goes through the steps below | Maybe |
| Ad | The app labels it Ad or Sponsored | Stored, not counted | No |
| Seen again | Same reel reopened | Stored, not counted twice | No |
| Skimmed | Watched under `WATCH_MIN_SECONDS` (1.5 s) | Counted; signals still apply | No |
| Seen before | Same content already labelled **in this mode** | Reuses that label. The cache is per mode, so modes never borrow each other's answers | No |
| Clear signals | The app's AI label, AI tool watermark or AI hashtag; brainrot tags, several weak tags, or weak tags with fast cuts | Label set from the signals | No |
| Unclear | Watched at least `MODEL_MIN_SECONDS` (1.5 s), and has a screenshot or at least 12 characters of text | Goes to the selected model | **Yes** |

The queue holds `MODEL_QUEUE_MAX` (20) videos and runs one at a time, longest-watched first. When it is full, the shortest-watched video is dropped and keeps its instant label.

### 3.6 SmolVLM2: inputs, processing, outputs

**Input to the model**

- Up to 3 screenshots, each scaled to 384 px on its longest side and passed as raw RGB bytes. Encoded once, then reused for every question.
- The question text, once per question.

**Questions (`SmolScoring.kt`).** By default there are 2 yes-or-no questions. `SMOLVLM_QUESTIONS=two` is the default because these are the questions the repo's earlier accuracy runs used, and the app needs the AI answer.

| Feature | Question | Candidate words |
|---|---|---|
| `brainrot` | Is this absurd meme content made only to keep people scrolling: Italian brainrot, skibidi, nonsense talking animals or sped-up edits? Answer yes or no. | yes, no |
| `ai` | Does this look AI-generated (made by an AI image or video tool) rather than filmed? Answer yes or no. | yes, no |

`SMOLVLM_QUESTIONS=six` is slower and asks 5 questions instead: the `ai` question above plus these four from `VISION.md`. In this mode the brainrot score is the average of meme and clickbait, and overlay text and faces are only recorded.

| Feature | Question | Candidate words |
|---|---|---|
| `v_meme` | Is this a meme or a real scene? Answer with one word. | meme, real |
| `v_clickbait` | Is this clickbait or informative? Answer with one word. | clickbait, informative |
| `v_overlay_text` | Is there large text overlaid on this image? Answer yes or no. | yes, no |
| `v_faces` | Does this show a human face prominently? Answer yes or no. | yes, no |

**Prompt sent for each question**

```text
<|im_start|>User:<image><image><image>{question}

On-screen text: {text}<end_of_utterance>
Assistant:
```

One `<image>` marker per screenshot. With no screenshot (a video recovered after a restart), the start becomes `User: ` and there is no image. On-screen text is never treated as model control tokens, so a caption cannot break out of its place in the prompt.

**Processing (`SmolVlmClassifier.kt`, `src/main/cpp/smol_core.cpp`)**

```mermaid
sequenceDiagram
  participant T as Triage queue
  participant K as SmolVlmClassifier (Kotlin)
  participant C as smol_core (C++)
  participant L as llama.cpp and mtmd
  T->>K: video, up to 3 screenshots, text
  K->>K: unload Gemma if it is in memory
  opt Model not in memory
    K->>C: nativeLoad(both GGUF files)
    C->>L: load language and vision models
  end
  K->>K: scale screenshots to 384 px, convert to RGB
  K->>C: nativeScore(RGBs, questions)
  C->>L: encode the screenshots once
  loop For each question
    C->>L: rewind to just after the images, decode the question
    L-->>C: scores for the next token
    C->>C: keep the 20 most likely first tokens
  end
  C-->>K: JSON with timings and top tokens
  K->>K: compute P(yes), decide flags
  K-->>T: brainrot, ai, probabilities, timings
```

Runtime settings:

| Setting | Value |
|---|---|
| llama.cpp source | Pinned commit, downloaded and compiled during the first native build. Always optimised, even in debug builds |
| Device | CPU, arm64-v8a only |
| Threads | `SMOLVLM_THREADS`, default 6, at slightly lowered priority so scrolling stays smooth |
| Context size | 2048 tokens |
| Image token limit | 48. Without this limit llama.cpp splits the screenshot into many tiles, and a call takes minutes |
| Image tokens in practice | 162 on a 384 by 293 px test image |

**Output.** The model does not write an answer. The code reads the probabilities for its first token, so one call per question is enough and the format cannot go wrong.

`nativeScore` returns JSON:

```json
{"encodeMs": 12611, "imageTokens": 162, "answers": [
  {"ms": 1321, "top": [[" No", -0.165], [" Yes", -2.118], [" The", -4.898]]}
]}
```

These numbers are from a real test on a computer, not a phone. `SmolScoring.candidateProb` then:

1. Finds the best token matching each candidate word, ignoring case and spaces. A first token like `Me` counts for `meme`.
2. Compares only those two: P(yes) = yes / (yes + no). In the example, P(yes) is 0.12.
3. Sets brainrot to yes at P(yes) 0.35 or above, and AI-made at 0.45 or above. These cut-offs are below 0.5 on purpose, since missing brainrot costs more than a false alarm. They are set by `SMOLVLM_BRAINROT_THRESHOLD` and `SMOLVLM_AI_THRESHOLD` in `.env`.

The result stored as the model's answer looks like `brainrot=0.12 ai=0.31`.

### 3.7 Gemma 3n: inputs, processing, outputs

**Input to the model**

- Up to `MODEL_FRAMES` screenshots (default 3) at 512 px wide, as bitmaps, best first.
- One prompt asking both questions at once. With more than one screenshot it says "from 3 screenshots of it" and "the pictures look", instead of "its screenshot" and "the picture looks".

Gemma returns yes or no, not probabilities, so the 0.35 and 0.45 cut-offs do not apply to it.

**Prompt (`GemmaClassifier.flagsPrompt`), when a screenshot is available**

```text
Label a short video from its screenshot and text. Usually: brainrot=no ai=no.
brainrot=yes only for absurd meme videos (Italian brainrot characters, skibidi, talking objects or animals in nonsense skits, sped-up edits).
ai=yes if the picture looks made by an AI image or video tool (glossy 3D renders, impossible scenes) or the text says AI made it.
Answer in this form: brainrot=yes or no ai=yes or no

Text: {text}
Answer:
```

**Prompt with no screenshot** (a video recovered after a restart, or a text-only model such as Gemma 3 1B)

```text
Label a short video. Usually: brainrot=no ai=no.
brainrot=yes only for absurd meme videos (Italian brainrot, skibidi, sped-up edits, gameplay under a story).
ai=yes only if the text says AI made it.

Text: Cricket highlights, last over
Answer: brainrot=no ai=no
Text: tralalero tralala bombardiro #brainrot
Answer: brainrot=yes ai=no
Text: Lion hugs a baby #aivideo
Answer: brainrot=no ai=yes

Text: {text}
Answer:
```

**Processing (`GemmaClassifier.kt`)**

1. Unload SmolVLM2 if it is in memory.
2. If Gemma is not in memory, create the `LlmInference` engine from the `.task` file (at most 1024 tokens and 3 images).
3. Open a new session for this video with temperature 0 and top-K 1, so the same input gives the same answer, and turn on vision if there is a screenshot.
4. Add the prompt and the screenshot, then call `generateResponse()`. MediaPipe applies Gemma's chat template and handles the image itself.

**Output.** Gemma writes text, normally `brainrot=no ai=no`. `ModelAnswer.parseFlags` also accepts forms like `Brainrot: 1` or `{"brainrot":0,"ai":1}`. Either flag can come back unknown. There are no probabilities in this mode, and an unreadable answer is stored as `model_failed`.

For both models: if no image was seen and the model says `ai=yes` while the text never mentions AI, the answer is treated as `no`, because it could only have been a guess.

### 3.8 Rules mode

No model and no download. The instant step is all that runs: the word lists and watch-time signals in `TriageSignals.kt` set brainrot or AI-made when a clear signal exists. A video with no clear signal stays not brainrot, with AI-made unknown.

### 3.9 How the answer becomes the stored label

Both models return the same result to `Triage.pump`, which applies it to the row already stored:

| Model says | Stored `tone` |
|---|---|
| Brainrot yes | `brainrot` |
| Brainrot no | `neutral` |
| Brainrot unknown | Stays as it was |

| Field | Value after a model answers |
|---|---|
| `ai_generated` | The AI flag, checked as described in 3.7 |
| `triage` | `model`, or `model_failed` when there was no usable answer |
| `model` | `smolvlm2` or `gemma3n` |
| `model_raw` | The raw answer, up to 300 characters |
| `model_ms` | Total time for the call |

Daily totals are corrected in the same database transaction, including the `rot` flag when a video becomes brainrot or AI-made, or stops being either. The session's brainrot level is updated the same way (`WellbeingWatch.onRelabel`). The screenshots are then freed. A failed call keeps the instant label.

### 3.10 Runtime rules

| Rule | Detail |
|---|---|
| One model in memory | Before a model runs, the other is fully unloaded. They are never loaded together |
| Unload when the queue empties | A model leaves memory as soon as no video is waiting for it, which makes Android far less likely to kill the service. While the user scrolls, videos usually arrive faster than the model labels them, so this rarely causes extra reloads. A 60 s idle timer is the backup |
| Switching modes | Videos waiting in the queue keep their instant label; a video being processed finishes, and the old model then unloads because its queue is empty |
| Phone support | SmolVLM2 is only offered when every CPU core reports the dot-product and half-precision features llama.cpp is built for (`CpuFeatures.kt`). Older cores would crash on the first calculation, so llama.cpp is never even loaded on them |
| Battery | A model only runs at 20 % battery or more, or while charging. Otherwise videos keep their instant label |
| Model not ready | While a selected model is downloading or missing, videos use the instant label |
| Restart | See "When Android restarts the service" in section 8. Recovered videos have text only, because screenshots are never saved |

### 3.11 Getting the model files

`ModelManager.kt` downloads a mode's files when it is selected, into the app's private `files/models` folder.

| | SmolVLM2 | Gemma 3n |
|---|---|---|
| `.env` settings | `SMOLVLM_LM_URL`, `SMOLVLM_MMPROJ_URL`, optional `SMOLVLM_*_SHA256` | `MODEL_URL`, and `GEMMA_DOWNLOAD_TOKEN` for Hugging Face |
| Source | Google Drive direct-download links | Gated Hugging Face repository |
| Checked on finish | Exact size, `GGUF` file header, SHA-256 when set | Minimum size |

Downloads resume after a break, wait for Wi-Fi if asked to, and reject web pages sent in place of the file. While a download runs, the app holds a partial wake lock and a Wi-Fi lock (`DownloadLocks.kt`, 2 hours at most), so it keeps going with the screen off or another app in front.

For USB development, `npm run model:serve` serves the Gemma file and any `SmolVLM2-*.gguf` files in `models/` at `http://localhost:8000/<file name>` over `adb reverse`. The token is only ever sent to `huggingface.co`, but it is built into the app, so anyone holding the APK can read it. It is for private test builds only.

Deleting a model on the Capture screen, or **Delete account** in Settings, removes the files. Log out keeps them. Uninstalling the app removes them too.

### 3.12 Comparing the modes: Evals screen (temporary)

**Compare classifiers** on the Capture screen opens the Evals screen. The user selects one mode, scrolls, waits for processing to finish, then switches. Each processed video adds one row to `classifier_evals` (`EvalLog.kt`), holding numbers and the short model answer, never captions or images.

| Time | Meaning |
|---|---|
| Waited | Video finished until the model started |
| Model load | Loading the model. 0 when it was already in memory |
| Screenshot encode | SmolVLM2 only; MediaPipe does not report it separately |
| Classification | Inference time |
| Total | Load, encode and classification together |

Summaries count only real model calls, so instant decisions cannot make a model look faster. The rows can be exported as JSONL. To remove the feature later, delete `EvalLog.kt`, `EvalsScreen.tsx` and `evalStats.ts`, and the code that refers to them.

### 3.13 Developer tools (adb only)

`EvalReceiver` only accepts broadcasts from adb (it needs the `DUMP` permission):

```bash
adb shell am broadcast -n com.resumepoc.app/expo.modules.accessibilityreader.EvalReceiver --es mode cases --es model smolvlm
```

| `--es mode` | What it does |
|---|---|
| `cases` | Scores `files/eval_cases.jsonl` with one model (`--es model gemma` or `smolvlm`, default `gemma`), through the same call live capture uses, and writes `files/eval.jsonl` |
| `box` | Opens the brainrot box now, over whatever is on screen |
| `brainrot_limit` | Sets the session brainrot limit (`--ef min 1`) and resets the session. The app sets it back from `.env` the next time it opens |
| `flags`, or no mode | Re-runs Gemma on stored captures, text only |

## 4. The cloud model (Gemini)

**What leaves the phone**, once a day, as numbers only:

| Field | Example |
|---|---|
| Minutes per topic | `{"passive_entertainment": 42, "food_nutrition": 8}` |
| Minutes per tone (no `distress`) | `{"brainrot": 12, "uplifting": 5}` |
| Screen time per app | minutes, opens, minutes after 23:00 |
| Health | steps, sleep minutes, bedtime and wake time, active minutes, resting heart rate |
| Habit | actions done, streak, check-ins sent (no `distress`) |
| Setup answers, for the user's current goals (self-reported, fixed choices only) | screen time band, control over stopping, steps band, sleep hours, bedtime, sleep quality, cigarettes per day, fruit and vegetable servings, stage of change, motivation type, confidence |

Setup answers also go in the plan request. The function checks them against an allowlist and passes them to Gemini, and does not log them. They are stored separately in the user's own profile (section 6).

Never sent: captions, OCR text, screenshots, app content, account names, or anything about heavy-topic (distress) videos.

**How the plan is made** (`supabase/functions/generate-plan`):
1. The function averages the user's last 14 days into a small set of features (averages, recent trend, days since the last action, bedtime consistency, feed tone).
2. It calls Gemini with the system prompt below, the user's goals, their setup answers if given, how the last plan went (see below), the local time, recent plan titles (to avoid repeats) and those features as JSON.
3. Gemini must answer in a fixed JSON schema: 3 to 5 actions, each with title, goal, minutes, a "why" tied to a real number, a concrete "how", a behaviour-change method and an optional measurable target. It also returns `brainrot_limit_minutes`.
4. The answer is checked (no shaming words, minutes 2 to 30, titles 60 characters, targets on the right goal and in range, brainrot limit 5 to 20, default 10). Models are tried in order `gemini-3.5-flash`, `gemini-3.8-flash`, `gemini-2.5-flash-lite`. If all fail, a fixed fallback plan is used, and the app keeps its offline starter plan.

### The day-to-day planning loop

```mermaid
flowchart TD
  Open["App opens on a new day"]
  Health["Sync Health Connect"]
  Settle["Settle earlier days<br/>measure each measurable task"]
  Send["Send goals, setup answers,<br/>last plan with results, 7-day history"]
  Server["generate-plan<br/>progression and suggested targets"]
  Gemini["Gemini writes today's plan<br/>and the brainrot limit"]
  Today["Today's tasks<br/>live progress, auto ticks"]

  Open --> Health --> Settle --> Send --> Server --> Gemini --> Today
  Today -- "the next day" --> Open
```

**Measurable tasks.** An action can carry one target (`src/plan/targets.ts`) that the app checks itself:

| Metric | Direction | Data | Allowed range |
|---|---|---|---|
| `steps` | at least | Health Connect | 1,000 to 20,000 |
| `short_video_minutes` | at most | Instagram, YouTube and TikTok time from usage stats | 15 to 360 |
| `screen_time_minutes` | at most | Whole-phone screen time from usage stats, leaving out the home screen, System UI and Sukoon | 60 to 720 |

**Automatic completion** (`src/plan/autoComplete.ts`, `autoDecision.ts`) runs in every app cycle, before and after the plan request:
- An "at least" target is ticked as soon as it is reached.
- An "at most" target can only be judged once its day is over. The next time the app opens, earlier days are measured in full and a met target is ticked at 23:59:59 of its own day, so it counts toward that day's streak.
- The user's own tick is never changed, and unticking an automatic tick stops the app from ticking it again.
- A day without data (no permission, or Health Connect not synced yet) is retried for 2 days, then settled as unknown.

**What the planner gets about the last plan** (`sync/index.ts`, checked by `progression.ts`):

| Field | Content |
|---|---|
| `previousDay` | The most recent earlier plan day: each task's title, goal, done or not, ticked automatically or not, its target and the measured number |
| `history` | Up to 7 days of planned and done counts |

From these the function works out in code:
- **Progression:** `step_up` when every task of the last plan was done, `ease` when not, `start` with no earlier plan.
- **Suggested targets:** a met target gets about 10 % harder and a missed one about 10 % easier, rounded (steps to 500, minutes to 5) and kept in range.

**Unfinished tasks** are replaced by the new plan. Gemini may bring back at most one, smaller and reworded, and never lists what was missed.

**The brainrot limit** comes from the plan. Gemini starts from 10 minutes, goes down to 5 when brainrot or AI-made minutes are high or the box opened often, and up to 20 only when they are already low. The app stores it and pushes it to the native service. Without a cloud plan, `NUDGE_BRAINROT_MIN` from `.env` is used.

**System prompt (summary of the rules it gets)**
- Find the biggest measured gap that matches the user's goals; build the day around one focus.
- Start with one anchor action of 5 minutes or less, so the streak is always reachable.
- One evidence-based method per action: if-then plan, habit stacking, changing surroundings, a slightly bigger step, noticing, a small reward, or doing it with someone.
- Smaller actions after 2 or more inactive days, framed as a fresh start; a small stretch after a 7-day streak.
- Concrete moments ("after lunch", "before you open TikTok"), hot-climate friendly options.
- Use feed tone: brainrot or long sessions get a swap action, low mood or hard news a gentle mood-lifting one, outrage or comparison a "mute one account" one.
- Use setup answers as estimates, mainly in the first week, and always prefer a measured value. Stage picks the method, confidence limits difficulty, motivation sets the framing. Never name these to the user.
- Follow the progression: a little harder after a fully done plan, a little lighter after a partly done one.
- At most two measurable tasks, using the suggested targets, with the number in the title.
- Bring back at most one unfinished task, smaller, never framed as catching up.
- Set `brainrot_limit_minutes` as described above.
- Only numbers from the data, no medical claims, no shame, no emoji, never mention specific videos, moods or diagnoses.

## 5. Notifications and check-ins

| Kind | When | Limits |
|---|---|---|
| Streak reminder | Usual time (default 19:00) if today has no action done | 2 per day, quiet hours 22:00 to 08:00 |
| Streak at risk | 21:30 if today has no action done and the streak is above 0 | Same |
| Keep going | 2 hours after the first action of the day (never before the usual reminder time), when the plan has more actions left | Once, and only if it falls before 21:30 |
| Plan still open | 21:30 when the day already counts but some of today's actions are not done | Once |
| Brainrot box | Minutes of brainrot or AI-made videos in one scrolling session reach the limit: the plan's `brainrot_limit_minutes`, else `NUDGE_BRAINROT_MIN` (default 10) | Once per session, outside the daily cap |
| Other check-ins | Long session (15 min) and late night (5 min after 23:00). The tone check-ins are off in focus mode | 3 per day together, 20 min apart, once per type per session |
| Heavy topics | 2 very heavy videos | Off in focus mode |
| Daily video limit | A heads-up at 80 %, a note at the limit (default 50 videos), then one each time another half of the limit goes by (75, 100 and so on) | The user sets the limit in Feed. Works even with check-ins off |
| Daily screen time limit | Today's minutes in the three apps from usage stats, checked at most every 2 minutes: a heads-up at 80 %, a note at the limit (default 90 min), then one every 30 min over | The user sets it in Feed. Works even with check-ins off |

**Streak notifications** (`src/streak/notificationPlan.ts`) work like Duolingo's: one action keeps the streak, and the "keep going" and "plan still open" notes cover the rest of the plan once the day already counts. They are scheduled with Android alarms, so they fire even if the app is closed and are re-armed after a reboot.

**The brainrot box** (`BrainrotBox.kt`) is the app's main check-in. When the session's brainrot minutes reach the limit, a card with the camel opens over Instagram, YouTube or TikTok and blocks the feed until the user picks one of two buttons:

| Button | Result |
|---|---|
| Take a break | Closes the box and goes to the home screen |
| Keep watching | Closes the box |

The card shows the session's brainrot or AI-made minutes, the limit, and why 10 minutes is the starting point: in Chiossi et al. (CHI 2023, 60 adults), 10 minutes of TikTok lowered how often people remembered a planned task from 80 % to 49 %, and a review of 71 studies (Nguyen et al., Psychological Bulletin 2025) links heavy short-video use with weaker attention and self-control. It is an accessibility overlay, so it needs no extra permission. It closes when the user goes to another app or the service stops. If it cannot open, for example because no target app is in front, a notification is sent instead.

A video counts toward the level when it is brainrot or AI-made (`Labels.isRot`). Minutes count when a video is stored and again when a model relabels it later (`WellbeingWatch.onRelabel`), so brainrot or AI found by SmolVLM2 or Gemma also counts toward the session level and can open the box. A session ends after a 10 minute gap.

Check-ins come straight from the accessibility service, so they work with the app swiped away. All thresholds live in `.env`.

## 6. Accounts and sign-in

Sukoon needs an account before setup. Accounts use **email and password** through Supabase Auth: no email confirmation, no social sign-in, and no password reset in the app yet. A user who forgets their password can be helped from the dashboard (Authentication → Users). Builds without cloud keys (development) have no accounts and go straight to setup.

### Pieces and where they run

| Piece | Where | Job |
|---|---|---|
| Supabase Auth (GoTrue) | Supabase cloud | Stores accounts and password hashes, issues access tokens (1 hour) and refresh tokens |
| `supabase-js` client | Phone (`src/sync/client.ts`) | Signs in, keeps the session and refreshes it before it expires |
| Encrypted session store | Phone (`src/auth/secureStorage.ts`) | The session is encrypted with a random AES key; the key is in the Android Keystore (`expo-secure-store`), the encrypted session in AsyncStorage |
| `AuthProvider` | Phone (`src/auth/AuthProvider.tsx`) | One source of truth for signed in or out: sign up, log in, log out, change password, delete account |
| Row-level security | Supabase Postgres | Every table only returns or accepts rows where `user_id = auth.uid()` |
| Edge functions | Supabase | `generate-plan` and `delete-account` check the access token (`verify_jwt`) and act only for that user |

### Where the app starts

| State | First screen |
|---|---|
| No cloud keys in this build | Welcome, then setup without accounts (Today once set up) |
| Signed out | Welcome: Create account, or I already have an account |
| Signed in, setup done on this phone | Today |
| Signed in, setup not done | Setup from the goals |

An anonymous session left by an older build counts as signed out.

### Sign up and log in

```mermaid
sequenceDiagram
  participant U as User
  participant A as App (AuthProvider)
  participant S as Supabase Auth
  participant DB as Postgres (row-level security)
  U->>A: email and password
  A->>S: signUp, or signInWithPassword
  S-->>A: session (access and refresh token, user id)
  A->>A: store the session encrypted
  alt Log in
    A->>DB: read my profile
    DB-->>A: goals, setup answers, settings
    A->>A: write them locally, then the phone steps
  else Sign up
    A->>A: setup (goals, questions, permissions)
    A->>DB: save my profile
  end
```

After either one, `routeAfterAuth` (`src/auth/afterAuth.ts`) decides where to go:
- **Setup already finished on this phone:** straight to Today. This happens when an older anonymous install signs up; that same anonymous user becomes the real account, keeping its plans and totals.
- **Log in with a finished profile** (a new phone or a reinstall): goals, answers and settings are restored, then only the phone steps are left: Permissions, Model and Apps. Those belong to the phone, not the account.
- **Otherwise:** setup from the goals.

Checks before sending (`src/auth/validate.ts`): an email that looks like an address, and a password of at least 8 characters on sign up. Supabase errors become plain messages: wrong email or password, already registered, too weak, too many tries, or no connection.

### The profile

The `profiles` row (owner-only) holds what follows the user to a new phone. The mapping is in `src/sync/profileMap.ts`.

| Saved to the profile | Stays on the phone |
|---|---|
| Goals, setup answers, language | Data sources (capture, usage, health) |
| Reminder time, quiet hours, notification types | Health Connect choices |
| Daily video and screen time limits, check-in switches | The selected model, downloads, Wi-Fi only |
| Whether setup was finished | The plan's brainrot limit (it comes back with the next plan) |

The app saves the profile 1.5 seconds after any of these settings changes (`AppState.update`), which includes finishing setup. It reads the profile back after log in. Values read back are checked one by one, and anything malformed is skipped. Plans and daily totals were already stored per user, so they need nothing extra.

### Every request after sign-in

- The client sends the access token with every database and function call.
- Row-level security and the functions' `verify_jwt` turn it into `auth.uid()`, so no request can read or change another user's rows.
- The anon key in the app only names the project. It is not a secret and grants nothing beyond what row-level security allows.
- The client refreshes the token by itself while the app is in use. Offline, the stored session still opens the app, and the sync waits.

### Account actions in Settings

| Action | What happens |
|---|---|
| Change password | `updateUser({ password })` while signed in |
| Log out | Clears this phone's personal data (tasks, plans, streak, settings, captured videos, Evals rows, thumbnails, pending notifications), signs out, back to Welcome. The downloaded models stay |
| Delete account | `delete-account` deletes the user on the server first, and every row they own goes with it (`on delete cascade`). Only then is the phone wiped, models included. If the server call fails, nothing is deleted |

`delete-account` (`supabase/functions/delete-account`) reads who is calling from their own access token and deletes only that user, with the service role key from the function's environment. The key never reaches the app.

### Supabase settings

| Setting | Value |
|---|---|
| Email provider | On; **Confirm email** off |
| Minimum password length | 8 (matches `MIN_PASSWORD`) |
| Anonymous sign-ins | Off once every install has the account build |

The same settings are in `supabase/config.toml` for a local stack. The app sends no emails, so no email service (SMTP) is needed.

## 7. Privacy in one table

| Data | Where it lives | How long |
|---|---|---|
| Screenshots | phone memory | seconds, deleted after labelling |
| Captions and OCR text | phone (`sukoon.db`) | 14 days |
| Labels and daily totals | phone | kept |
| Model files | phone, in the app's private storage | until deleted, or the app is uninstalled |
| Evals rows (timings and short model answers) | phone (`sukoon.db`) | newest 5000, until cleared |
| Account email and password hash | Supabase Auth; the app never stores the password | until the account is deleted |
| Login session | phone, encrypted (Android Keystore key) | until log out |
| Goals, setup answers, portable settings | your `profiles` row in Supabase, owner-only, plus the phone | until the account is deleted |
| Last plan's results (task titles the planner wrote, done or not, measured steps and screen minutes) | phone (sent with each plan request, not stored in the cloud) | kept with the actions |
| Daily totals (no distress) | Supabase, behind row-level security | until the account is deleted |
| Plan text | Supabase and phone | kept |

**Delete account** in Settings deletes the account and everything stored in it, then this phone's data and both models. **Log out** clears this phone's personal data but keeps the account and the models. Both on-device models run entirely on the phone, so screenshots and captions never leave it for classification.

## 8. Test results on a real phone

These are earlier measurements, kept for history. They predate the current two-label SmolVLM2 and Gemma setup and were not measured on every phone. Use the Evals screen (section 3.12) for current numbers on a given phone. The most recent command-line comparison is in [MODEL_TESTING_GUIDE.md](MODEL_TESTING_GUIDE.md).

Phone: Realme RMX5303, Android 15, 8 GB RAM. 48 captures from Instagram, YouTube and TikTok, labelled by hand and scored with `EvalReceiver` (run with `adb shell am broadcast -n com.resumepoc.app/expo.modules.accessibilityreader.EvalReceiver`).

The run was stopped after 32 of the 48 captures to save time. 21 of the 32 were real videos and were scored.

| | Before the fixes (first 8) | After the fixes (32 captures, 21 videos) |
|---|---|---|
| Non-video screens skipped | not filtered (13 of 48 were login, onboarding or menus) | 32 of 32 correct |
| Gemma topic | 3 of 8 (38 %) | **21 of 21 (100 %)** |
| Gemma tone | always "uplifting" on empty screens | 14 of 21 (67 %); every miss was "uplifting" for a neutral video |
| Keyword rules topic | every video "late night" because of a time rule | 12 of 21 (57 %) |
| Keyword rules tone | | 20 of 21 (95 %) |
| Gemma time per video (CPU) | 60 to 100 s | median 51 s (first call 218 s while loading) |
| Gemma confidence | always 0.95 | 0.9 when right; no confident wrong answers |

**Fixes behind these numbers:** app chrome stripped from the text, non-video screens skipped (and not counted toward the video limit), a neutral prompt with clear rules, ads labelled without the model, the rules' late-night override removed (time of day is tracked separately), CPU as the safe default after the GPU hung on this phone's Mali GPU. After this run the tone prompt was tightened so songs, drama and celebrity clips count as neutral, which targets the 7 tone misses; that change is not yet re-measured.

**Speed is the open problem.** About 50 s per video on this phone's CPU is far slower than people scroll, so most videos are labelled by the keyword rules first. Next step: label with rules immediately and let Gemma relabel the stored text in the background while the phone charges (screenshots are already gone by then, so that pass is text only).

### Focus mode with Gemma 3 1B (two flags only)

Focus mode asks the model only two things: is it brainrot, and is it AI-made. This experiment tried Gemma 3 1B int4 (0.55 GB, text only, `MODEL_FILE=gemma3-1b-it-int4.task`) for this. The app has since gone back to Gemma 3n with screenshots, because the text-only model missed most brainrot and AI videos when the giveaways were removed from their text. It was scored on 14 labelled cases on the test phone's CPU (`--es mode cases`, cases in `files/eval_cases.jsonl`, an optional prompt override in `files/flags_prompt.txt`).

| Prompt tried | Brainrot right | AI right | False positives | Time per video |
|---|---|---|---|---|
| Old JSON prompt ending in `{"brainrot":` | 0 of 6 (said brainrot to all) | not parseable | 6 | 15 to 27 s |
| Long `brainrot=no ai=no` prompt | 13 of 14 | 9 of 14 | 0 | 15 s |
| Short bare yes/no question | 11 of 14 | 9 of 14 | rambled on 7 | 4 to 54 s |
| **Short `brainrot=no ai=no` prompt (shipped)** | **13 of 14** | **10 of 14** | **0** | **15 s** |
| One word (normal, brainrot, ai, both) | 13 of 14 | 11 of 14 | 1, rambled once | 14.5 s |

- The `.task` bundle wraps the prompt in Gemma's chat template, so a prompt cannot end inside the answer. A fixed answer line that the examples repeat works far better than JSON for a 1B model.
- About 15 s per call whatever the prompt length or answer length, against 48 to 85 s for Gemma 3n: 3 to 5 times faster.
- The model misses AI videos whose only clue is a platform label or #aivideo. Those never reach it: the signals gate labels them first (platform AI labels, AI hashtags, AI tool names in on-screen text). The model is the fallback for the rest.

### When Android restarts the service

The model queue and the list of recently seen reels live in memory, so each is backed by storage:

| Situation | What happens |
|---|---|
| Restart with videos waiting for the model | On start, rows from the last 24 h still marked `queued` (at most 30, longest watched first) are queued again from their stored text |
| Restart while the model was on a video (`model_running`) | That video gets one more try (`model_retry`) |
| The retry dies too | Marked `model_failed`; it keeps its instant label, so one bad video cannot crash the service in a loop |
| Waiting longer than 24 h, no model, battery low, or dropped from a full queue | Keeps its instant label (`rules`) instead of waiting forever |
| Reopening an app on a reel seen before the restart | Still caught as a rewatch: the last 5 reel keys per app are saved in a private file (`sukoon_recent`), wiped with "delete all data" |
| The reel on screen when the service died | It was not stored yet, so it is counted once when capture resumes; only the seconds before the restart are lost |
| Work arrives after the service stopped (a model answer, a late screenshot) | It is dropped instead of crashing the app; seen when the service was turned off while a model was busy |
| A system settings screen is missing on the phone | The button opens Sukoon's app info page instead of crashing |

Tested on the phone by killing the process during scrolling (4 waiting videos recovered and labelled) and twice during one video's model call (`model_running`, then `model_retry`, then `model_failed`).
