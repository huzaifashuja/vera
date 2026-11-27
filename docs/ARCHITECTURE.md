# Vera: how it works

Vera helps people keep small healthy habits. It notices what they watch on Instagram Reels, YouTube Shorts and TikTok, keeps a Duolingo-style daily streak of small actions, and nudges gently when scrolling turns heavy or endless. Everything about the videos themselves stays on the phone. Only daily totals go to the cloud, where Gemini writes the next day's plan.

AI runs in five places, split by how sensitive the data is. The first four run through Firebase AI Logic:

| Job | Where | Sees | Never sees |
|---|---|---|---|
| Label each video: brainrot, AI-made and content signals (section 3) | Gemini Nano on the phone, `ONLY_ON_DEVICE`. Android only allows it while Vera is in front | One video's text and up to four screenshots (one 2x2 grid image) | Anything from other apps. It cannot reach the cloud at all |
| Lumi's replies about feelings (section 4a) | Gemini Nano on the phone, `ONLY_ON_DEVICE`; a written reply without Nano | The user's message and the private part of the chat | The cloud |
| Write today's 3 to 5 small actions (section 4) | Cloud Gemini (`GoogleAIBackend`), once a day | Daily numbers and setup answers | Captions, screenshots, app content, accounts |
| Lumi's coaching answers with tools (section 4a) | Cloud Gemini with function calling | The message, recent turns, a snapshot of numbers and settings, tool results | Captions, screenshots, feelings, the trusted contact |
| Find the right study or guide for a question (section 4a) | `kbSearch` Cloud Function: Vertex AI embeddings and Firestore vector search | The question the coach passes to a tool | The user's numbers or anything private |

Vera uses one on-device model, Gemini Nano. On the Capture screen (Settings, then **Capture and model**) the user picks Gemini Nano or keyword Rules with no model; Rules is also the fallback on phones that do not have Nano. Videos are never sent to cloud Gemini, on purpose. Section 3 explains the on-device path from input to output.

## 1. The whole system

```mermaid
flowchart TD
  subgraph Phone["Phone (Android)"]
    A11y["Accessibility service<br/>sees which app is in front"]
    Session["Capture session<br/>every 1 s while scrolling"]
    Shot["Screenshot, 512 px, in memory<br/>+ ML Kit OCR"]
    Filter{"Is it a video or a picture post?<br/>(not a login, menu, onboarding)"}
    Route{"Triage and the<br/>selected classifier"}
    Nano["Gemini Nano<br/>Firebase AI Logic, on-device only"]
    Rules["Instant signals only"]
    Store[("SQLite sukoon.db<br/>per video + daily totals")]
    Watch["Wellbeing watch<br/>session minutes, video count"]
    Notify["Notifications with Lumi<br/>check-ins, limits, streak"]
    Box["Brainrot box<br/>over the feed"]
    App["Vera app<br/>5 tabs: Today, Insights, Feed, Breaks, Settings"]
    Breaks["Breaks hub<br/>4 games, Lumi's pick"]
    Verse["Daily verse<br/>opt-in, with recitation"]
    Guest["Guest mode<br/>anonymous user"]
    HC["Health Connect<br/>steps, sleep, exercise"]
    Usage["Usage stats<br/>minutes and opens per app"]
  end
  subgraph Cloud["Cloud"]
    Fire[("Firestore<br/>users/uid: profile, daily_aggregates,<br/>plans, user_actions, break_sessions")]
    AILogic["Firebase AI Logic<br/>cloud Gemini, daily plan"]
    Auth["Firebase Auth<br/>email, password, guests"]
    AppCheck["App Check<br/>Play Integrity or debug token"]
  end

  A11y --> Session --> Shot --> Filter
  Filter -- no --> Drop["Dropped, not counted"]
  Filter -- yes --> Route
  Route -- "Gemini Nano selected and needed" --> Nano
  Route -- otherwise --> Rules
  Nano --> Store
  Rules --> Store
  Store --> Watch --> Notify
  Watch --> Box
  Store --> App
  HC --> App
  Usage --> App
  App -- "daily totals, profile, tasks, breaks<br/>(no captions or images)" --> Fire
  App -- "daily totals and setup answers only" --> AILogic
  AILogic -- "plan" --> App
  AppCheck -. "guards every call" .-> AILogic
  Watch -- "Take a break" --> Breaks
  Notify -- "Take a break" --> Breaks
  App --- Breaks
  App --- Verse
  Guest --> Auth
  App -- "sign in, sign up, delete account" --> Auth
```

The cloud side is Firebase only: Auth, Firestore (rules in `firestore.rules`, so each user reaches only `users/{their uid}`), Firebase AI Logic and App Check. There are no server functions of our own. The plan is made in the app (`src/plan/ai/generatePlan.ts`) and deleting an account runs on the phone (section 6). Gemini Nano is downloaded and stored by Android, not by the app (section 3.10).

### The app at a glance

| Place | What it shows |
|---|---|
| Welcome | Create account, I have an account, or Continue as a guest (section 6) |
| Setup | Goals, Baseline, Readiness, an optional verse step (section 5b), Permissions, Model (asks Android to download Gemini Nano), Apps. Every Baseline and Readiness question must be answered; there is no skip. An account restored on a new phone with unanswered questions goes through them again. Permissions come before the download so it can keep running in the background |
| Today | The streak card (the count, today's ring and the last 7 days, section 5), Lumi's message, the verse card (opt-in), the daily plan with the user's goals as a row of chips (a check once a goal has a done action) and "Breaks with Lumi" (section 5a). Done tasks stay raised white cards, with a check, a struck-through title and, when the app ticked it, a "Done automatically" chip. A measurable task shows its progress, such as "3,200 of 5,000 steps". Compact tiles (videos, video app time, brainrot, steps) share one height per row; with no app sharing steps with Health Connect, the Steps tile says so and opens Health Connect |
| Insights | The week: minutes and opens per app, the brainrot section (minutes of brainrot or AI-made videos per day, the session limit and whether the plan set it, brainrot boxes opened) and health (steps, sleep, active minutes, resting heart rate). When step access is given but no app shares steps, a card explains how to allow it in Health Connect |
| Feed | All six limits (section 4) and the check-in switches that apply in focus mode |
| Breaks | The Breaks hub: Lumi's pick in a dark card with its reasons, the research and its Start button inside, then the other three games and recent breaks (section 5a) |
| Settings | An Account section (guest or email), the verse switch with its sources, reminders, data and privacy. A crash screen offers Try again. **Capture and model** opens the Capture screen: capture status, the classifier picker and recent captures. Its **Model results** row opens the Evals screen |

The look follows `CLAUDE.md`. The logo is the team's Vera mark: a forest ring of two swooshes holding four sage leaves around a coral dot, with the VERA wordmark. Its source is `assets/brand/vera-logo-source.png`: `scripts/make-brand.py` traces it into smooth Bezier outlines (`assets/brand/vera-mark.json` and `vera-logo.svg`), which `ui/Logo.tsx` draws in the app, and renders the launcher, adaptive and monochrome icons, the splash, the favicon and the notification icon from the same curves. Lumi's poses come from `scripts/make-poses.py`. Dark hero cards use soft forest and coral light with fine hill lines (`Aurora` in `ui/Atmosphere.tsx`).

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
  S->>C: start session (Lumi badge shows)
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
    S->>G: text + up to 4 screenshots in one 2x2 grid
    G-->>S: brainrot and AI-generated flags
    S->>D: update the label and daily totals
    S->>S: frames deleted from memory
  end
  Note over S,G: Not in front: the row stays queued until Vera opens
  W-->>U: brainrot box, check-in or limit notification if a limit is crossed
```

### When screenshots are taken

- **Only** while Instagram, YouTube or TikTok is in front, that app's switch is on, and capture is not paused.
- **The accessibility service only hears from those three apps.** Its `packageNames` filter lists Instagram, YouTube and TikTok and their Lite apps, so no other app, such as a banking app, ever sends it events. Banking apps often refuse to open while a service can watch them. Because the service cannot see other apps open, it notices leaving by checking the window in front about once a second while a capture session runs (`FrontCheck.kt`). After 2 seconds in another app the session ends. The notification shade, the keyboard and Vera's own overlays do not count as leaving.
- **Every 1 second** while the user scrolls. Ticking pauses after 4 seconds with no scrolling and stops when they leave the app or lock the screen.
- **Never in a video's first 0.6 seconds** (`CaptureSession.FRAME_DELAY_MS`), and not while a swipe's new text has yet to appear (up to 2 s). A skipped video costs no screenshot, and a frame taken mid-swipe can no longer land on the previous video. The quick read right after a swipe still reads the text, to find where one video ends.
- **The first screenshot is due 0.6 s in.** A tick is scheduled for that moment rather than the next whole second. If the video closes while that screenshot is still being read, its row waits for it (up to 2.5 s), so every video watched for 1 second or more reaches the model with at least one screenshot.
- Each screenshot is shrunk to **512 px wide** and kept **in memory** while the video is on screen. OCR reads the text burned into the video.
- Each frame gets a score (`FramePick.kt`): more detail scores higher, on-screen text adds points, and blank frames (black, white, a fade) score lowest. Near-duplicates are skipped by image hash. A video keeps its **3 best distinct frames** across its whole time on screen, and they are sorted best first. Scoring took about 3 ms per frame on a Realme RMX3930.
- When the user moves to the next video, its best frames (up to 4, as one 2x2 grid image) go to Gemini Nano together with the text, and are freed right after labelling. Gemini Nano only runs while Vera is in front, so when the call has to wait, the frames are saved as small JPEGs in Vera's private no-backup storage (`FrameStash`: no other app can read them, never in a cloud backup) until Vera is opened, then deleted as soon as the model is done with the video, and after 24 hours at the latest. **No screenshot is ever uploaded.**

## 3. On-device classification

This section follows one finished video from input to stored label. If you read only one part of this document to understand the on-device models, read this one.

### 3.1 The two modes

The user picks one mode on the Capture screen. The choice is stored in `sukoon_prefs`, so it keeps working when the app is closed. Onboarding selects Gemini Nano if the phone has it and the user downloads it, and Rules if they skip. Gemini Nano is the only on-device model; Rules is the fallback on phones that do not have it.

| | Gemini Nano | Rules |
|---|---|---|
| Runtime | Android AICore, called through Firebase AI Logic (`FirebaseAIOnDevice`, `InferenceMode.ONLY_ON_DEVICE`) in `NanoClassifier.kt` | None |
| Model files | None in the app. Android downloads and stores the model, shared by every app on the phone | None |
| Which Nano | Gemini Nano 4 (`OnDeviceModelOption.PREVIEW`) by default, which needs the phone enrolled in the AICore developer preview. The stable option (Nano v2 or v3) is used when the `nano_preview` setting is off | None |
| Sees the screenshot | Yes, up to four: the best frames `CaptureSession` kept, in one 2x2 grid image | No |
| Reads the text | Yes, up to 600 characters of caption, hashtags and on-screen text | Fixed word lists |
| Questions asked | 7 in one prompt (brainrot, AI-made, mood, informational, ad, clickbait, shopping) | Keyword guesses for the five content signals |
| Raw output | Seven short lines, `BRAINROT: yes or no` ... `SHOPPING: yes or no` | Matched signals |
| Runs only | While Vera is in front (an AICore rule) | Always, instantly |
| Needs | A phone with Gemini Nano, and battery at 20 % or more or charging | Nothing |

### 3.2 What is classified: two labels only

`Labels.FOCUS_TWO_LABELS` is `true`, so every video gets just two labels:

| Label | Values | Stored as |
|---|---|---|
| Brainrot | yes or no | `tone` is `brainrot` or `neutral` |
| AI-generated | yes, no or unknown | `ai_generated` is 1, 0 or empty |

A video that is brainrot **or** AI-generated counts toward the brainrot level (`Labels.isRot`), once even when both are true. Its minutes are kept per day as the `rot` flag, next to `ai_generated`.

**The model is not asked about food, sleep, fitness or any other topic.** The `category` field is always `other`, and `confidence` stays at a fixed 0.5 that carries no meaning in this mode. The other tones (low mood, outrage, hard news and so on) are off too.

Setting `FOCUS_TWO_LABELS` to `false` brings back the keyword categories and tones. Gemini Nano only answers the two flags, so categories and other tones would then come from the keyword rules alone.

### 3.3 The full path of one video

```mermaid
flowchart TD
  Capture["Capture session<br/>text, OCR, up to 4 screenshots in memory"]
  Finished["Video finished"]
  Skip{"Blank skim, not a video,<br/>ad, or seen again?"}
  Direct["Stored directly, no model"]
  Gates["Triage gates<br/>skimmed, seen before, clear signals"]
  Decided["Stored with an instant label"]
  Ask{"Worth asking, and is the<br/>selected model ready?"}
  Front{"Is Vera in front?"}
  Deferred["Row stays queued with its<br/>instant label, screenshots saved<br/>privately until Vera opens"]
  Open["User opens Vera"]
  Instant["Stored with an instant label<br/>row marked queued"]
  Queue["Model queue<br/>longest-watched first, at most 20"]
  Nano["Gemini Nano<br/>ON_DEVICE only"]
  Flags["Brainrot and AI flags"]
  Relabel["Row and daily totals updated<br/>screenshots deleted"]
  Log["Evals row"]

  Capture --> Finished --> Skip
  Skip -- yes --> Direct
  Skip -- no --> Gates
  Gates -- decided --> Decided --> Log
  Gates -- unknown --> Ask
  Ask -- no --> Decided
  Ask -- yes --> Instant --> Queue
  Queue --> Front
  Front -- yes --> Nano --> Flags
  Front -- no --> Deferred --> Open
  Open -- "text-only pass" --> Nano
  Flags --> Relabel --> Log
```

### 3.4 Inputs

`CaptureSession` builds one `FinishedReel` per video:

| Input | Source | How it is limited |
|---|---|---|
| App text | Accessibility tree: caption, hashtags, song, creator | App buttons and duplicates removed by `VideoText.content` |
| On-screen text | ML Kit OCR of the screenshots | Same clean-up |
| Screenshots | Android screenshot API, shrunk to 512 px wide, starting 0.6 s into the video, then every 1 s | The 4 best distinct frames held in memory, best first. Gemini Nano takes a single image, so two to four go as one 2x2 grid. Saved privately only while a video waits for Vera to open (`FrameStash`) |
| Watch time, swipes, visual cuts | Capture session | Used by the triage gates, not sent to a model |

The text the model gets comes from `NanoPrompt.text`: cleaned text with lines joined by ` / `, cut to 600 characters, or `(no text)` when empty.

### 3.5 Triage: most videos never reach a model

Models are slow, so `AccessibilityReaderService` and `Triage.kt` apply these checks in order. Each video is stored and counted immediately, so counts, limits and check-ins stay live.

| Step | Rule | Result | Model? |
|---|---|---|---|
| Blank skim | Swiped past with nothing readable | Counted as skimmed | No |
| Not a video | Login, menus, story trays, home feed posts | Stored for review, not counted | No |
| Picture post | Instagram's "Reel by" label without the play label (a still-image reel), or a still picture with its own text between two swipes right after a video, in any of the three apps (`VideoText.isPictureInFeed`). Sheets and prompts such as "Not interested" are excluded | Counted as a video and goes through the steps below | Maybe |
| Ad | The app labels it Ad or Sponsored | Stored, not counted | No |
| Seen again | Same reel reopened more than 15 s after leaving it (sooner, it simply continues; see below) | Stored, not counted twice | No |
| Skimmed | Watched under `WATCH_MIN_SECONDS` (1 s) | Counted; signals still apply | No |
| Seen before | Same content already labelled **in this mode** | Reuses that label. The cache is per mode, so modes never borrow each other's answers | No |
| Clear signals | The app's AI label, AI tool watermark or AI hashtag; brainrot tags, several weak tags, or weak tags with fast cuts | Label set from the signals | No |
| Unclear | Watched at least `MODEL_MIN_SECONDS` (1 s), and has a screenshot or at least 12 characters of text | Goes to the selected model | **Yes** |

**Watch time is measured over the whole video.** A video's watch time runs from the swipe that brought it to the swipe that left it. Three cases used to cut one video into short pieces, each under the threshold, so a video watched for seconds was stored as skimmed (`ReelKeys.kt`, `CaptureSession.kt`):

| Case | Now |
|---|---|
| The caption loads after the swipe (only buttons at first, or the creator before the caption) | Up to 4 s after a swipe, with no new swipe, text that arrives or grows is the same video. It keeps the swipe as its start |
| More text appears around the same caption without a swipe (the comments open) | Same video |
| The user leaves (Home, the shade, screen off) and comes back to the same video within 15 s | The video continues; the time away is left out |

The queue holds `MODEL_QUEUE_MAX` (20) videos and runs one at a time, longest-watched first. When it is full, the shortest-watched video is dropped and keeps its instant label. When Gemini Nano cannot run because Vera is not in front, the video being tried and every video behind it keep their instant label and stay marked `queued` (section 3.9).

### 3.6 Gemini Nano: inputs, processing, outputs

**Input to the model** (`NanoClassifier.kt`)

- The best kept frames, up to `MODEL_FRAMES` (4): one alone, scaled to 512 px on its longest side, or two to four in a 2x2 grid with each cell at that size (an empty cell is black). Gemini Nano takes a single image per call, so the grid is how it sees several moments of the video. A video labelled later, when Vera opens, gets the frames saved for it in `FrameStash`.
- One prompt (`NanoPrompt.build`) that holds the video's text and asks both questions at once.

**The prompt.** It tells the model it labels one short video from a social media feed, adds "The image is a screenshot of the video" for one screenshot, or "The image is a 2x2 grid of N screenshots of the same video, taken at different moments" for two to four, quotes the caption and on-screen text (double quotes in the text are swapped for single quotes), and asks:

| Flag | Question | Answer line |
|---|---|---|
| `brainrot` | Is it brainrot: low-effort, overstimulating content made only to keep people scrolling (random meme edits, nonsense trends, split-screen gameplay under unrelated audio, AI slop)? Tutorials, news, music, sport, comedy sketches and personal stories are not brainrot | `BRAINROT: yes or no` |
| `ai` | Is it made with AI (AI-generated images, video or voice)? | `AI: yes or no` |
| `sentiment` | How does it tend to leave the viewer feeling: positive, negative or neutral? | `MOOD: positive, negative or neutral` |
| `informational` | Does it mainly teach or inform (how-to, explainer, news, facts, recipe)? | `INFO: yes or no` |
| `ad` | Is it an advert or paid promotion (sponsored, paid partnership, brand deal, #ad)? | `AD: yes or no` |
| `clickbait` | Does it hook with an exaggerated or withheld promise to keep you watching? | `CLICKBAIT: yes or no` |
| `shopping` | Does it push the viewer to buy or spend (product links, discount codes, prices, link in bio, hauls)? | `SHOPPING: yes or no` |

The model is told to reply with exactly those seven lines. Settings: `maxOutputTokens` 64, temperature 0, and a call is cut off after 30 s. The five content signals (`ContentSignals.kt`) also get an instant keyword guess in eight European languages; the model's answer replaces it, except that an explicit ad label always stays an ad. They are stored per video and as daily flags (`positive`, `negative`, `informational`, `ad`, `clickbait`, `shopping`) and shown on Insights.

**Processing**

```mermaid
sequenceDiagram
  participant T as Triage queue
  participant K as NanoClassifier (Kotlin)
  participant F as Firebase AI Logic
  participant A as AICore (Gemini Nano)
  T->>K: video, best screenshot, text
  K->>F: generateContent(image, prompt), ONLY_ON_DEVICE
  F->>A: run on the phone
  A-->>F: two answer lines
  F-->>K: response and inferenceSource
  K->>K: reject unless inferenceSource is ON_DEVICE
  K->>K: read the two lines
  K-->>T: brainrot, ai, timings
```

**Never the cloud.** The model is built in `ONLY_ON_DEVICE` mode, which has no cloud fallback. As a second guard, every response's `inferenceSource` is checked, and an answer that did not come from the device is thrown away and the video keeps its instant label. Phones without Gemini Nano use Rules instead. The model name passed to Firebase is only used by cloud modes and is never called.

**Output.** The model writes its two lines and the code reads them with two patterns (`NanoPrompt.parse`). Unlike a model that returns probabilities, there are no scores here: each flag is yes, no or unknown (when a line is missing). The earlier probability cut-offs (0.35 for brainrot, 0.45 for AI-made) therefore no longer apply to this model.

The result stored as the model's answer is the raw two lines, cut to 120 characters.

If no image was seen and the model says AI-made while the text never mentions AI, the answer is treated as `no`, because it could only have been a guess (`ModelAnswer.checkedAi`).

### 3.7 Rules mode

No model and no download. The instant step is all that runs: the word lists and watch-time signals in `TriageSignals.kt` set brainrot or AI-made when a clear signal exists. A video with no clear signal stays not brainrot, with AI-made unknown.

### 3.8 How the answer becomes the stored label

Gemini Nano returns its result to `Triage.pump`, which applies it to the row already stored:

| Model says | Stored `tone` |
|---|---|
| Brainrot yes | `brainrot` |
| Brainrot no | `neutral` |
| Brainrot unknown | Stays as it was |

| Field | Value after a model answers |
|---|---|
| `ai_generated` | The AI flag, checked as described at the end of 3.6 |
| `triage` | `model`, or `model_failed` when there was no usable answer |
| `model` | `gemini-nano` |
| `model_raw` | The raw answer, up to 300 characters |
| `model_ms` | Total time for the call |

Daily totals are corrected in the same database transaction, including the `rot` flag when a video becomes brainrot or AI-made, or stops being either. The session's brainrot level is updated the same way (`WellbeingWatch.onRelabel`). The screenshots are then freed. A failed call keeps the instant label.

### 3.9 Runtime rules

| Rule | Detail |
|---|---|
| Only while Vera is in front | Android lets on-device inference run only while the app making the call is in the foreground. Videos are captured while Instagram, YouTube or TikTok is in front, so a call made then fails. `NanoClassifier` tells that apart from a real failure by checking whether Vera's process is in the foreground and its screen is showing (`AppVisibility`) |
| Deferred, not failed | A call that fails because Vera is not in front comes back `deferred`. `Triage` then empties its in-memory queue: the video and every video behind it keep their instant rules label and stay marked `queued` in the store (`deferRow`), and their screenshots are saved to `FrameStash` and freed from memory. They are not marked failed |
| Labelled when Vera opens | When Vera comes to the foreground (`OnActivityEntersForeground` in the module), the service runs `recoverModelQueue`: videos waiting for the model are queued again from their stored text and labelled by Gemini Nano with the screenshots saved for them. Each video's screenshots are read from `FrameStash` only when the model reaches it (`Triage.pump`), so a long queue never holds them all in memory, and are deleted when the model is done with it |
| A real failure | A failed call while Vera is in front, or a response not from the device, keeps the instant label and the row is marked `model_failed` |
| Memory | AICore owns the model's memory and frees it itself. `unload` does nothing for Gemini Nano |
| Switching to Rules | Videos waiting in the queue keep their instant label |
| Phone support | Gemini Nano is available only when Android reports it as available or downloadable. Otherwise the phone is in Rules mode (the setup step says "Rules mode on this phone") |
| Battery | The model only runs at 20 % battery or more, or while charging. Otherwise videos keep their instant label |
| Model not ready | While Gemini Nano is downloading or missing, videos use the instant label |
| Restart | See "When Android restarts the service" in section 8 |

### 3.10 Getting Gemini Nano

The app does not download model files. `NanoModel` (in `NanoClassifier.kt`) asks Android's AICore: `FirebaseAIOnDevice.checkStatus()` for the state, and `FirebaseAIOnDevice.download()` to start the download, with progress shown on the Capture screen and in setup. AICore stores the model and shares it with every app on the phone, so Vera has nothing to pause, resume or delete, and deleting the account or logging out does not touch it.

| State on the Capture screen | Meaning |
|---|---|
| `ready` | Available now |
| `downloading` | AICore is downloading it |
| `absent` | Downloadable, not on the phone yet |
| `error` | The status check or the download failed |
| `unsupported` | This phone has no Gemini Nano: Rules mode |

Gemini Nano 4 (`PREVIEW`) is asked for by default and needs the phone enrolled in the AICore developer preview. Android decides how the download runs.

### 3.11 Model results: Evals screen (temporary)

**Model results** on the Capture screen opens the Evals screen. It shows how Gemini Nano labelled each video and how long it took, with videos sorted in Rules mode next to them. Each processed video adds one row to `classifier_evals` (`EvalLog.kt`), holding numbers and the short model answer, never captions or images.

| Time | Meaning |
|---|---|
| Waited | Video finished until the model started |
| Model load | Not measured for Gemini Nano, so 0 |
| Screenshot encode | Not measured separately for Gemini Nano |
| Classification | Inference time |
| Total | Load, encode and classification together |

Summaries count only real model calls, so instant decisions cannot make the model look faster. The rows can be exported as JSONL. To remove the feature later, delete `EvalLog.kt`, `EvalsScreen.tsx` and `evalStats.ts`, and the code that refers to them.

### 3.12 Developer tools (adb only)

`EvalReceiver` only accepts broadcasts from adb (it needs the `DUMP` permission):

```bash
adb shell am broadcast -n com.resumepoc.app/expo.modules.accessibilityreader.EvalReceiver --es mode cases --es model nano
```

| `--es mode` | What it does |
|---|---|
| `cases` | Scores `files/eval_cases.jsonl` with Gemini Nano (`--es model nano`, the default and only model), through the same call live capture uses, and writes `files/eval.jsonl` |
| `box` | Opens the brainrot box now, over whatever is on screen |
| `brainrot_limit` | Sets the session brainrot limit (`--ef min 1`) and resets the session. The app sets it back from `.env` the next time it opens |
| `seed` | Adds made-up videos to the past days (`--ei days 6`), to try Insights and plans on an emulator |

## 4. The cloud model (Gemini, through Firebase AI Logic)

**What leaves the phone**, once a day, as numbers only:

| Field | Example |
|---|---|
| Minutes per topic | `{"passive_entertainment": 42, "food_nutrition": 8}` |
| Minutes per tone (no `distress`) | `{"brainrot": 12, "uplifting": 5}` |
| Screen time per app | minutes, opens, minutes after 23:00 |
| Health | steps, sleep minutes, bedtime and wake time, active minutes, resting heart rate |
| Habit | actions done, streak, check-ins sent (no `distress`) |
| Setup answers, for the user's current goals (self-reported, fixed choices only) | screen time band, control over stopping, steps band, sleep hours, bedtime, sleep quality, cigarettes per day, fruit and vegetable servings, stage of change, motivation type, confidence |

Setup answers also go in the plan request. The app checks them against an allowlist (`sanitizeBaseline`) and passes only those to Gemini. They are stored separately in the user's own profile (section 6).

Never sent: captions, OCR text, screenshots, app content, account names, or anything about heavy-topic (distress) videos.

Separately from the plan request, the account keeps the profile, every daily task with its done state and every break, so they come back after logging out or on a new phone (section 6). None of it goes to Gemini beyond the last plan's results and 7-day counts listed below.

**How the plan is made** (`src/plan/ai/generatePlan.ts`, which calls Gemini through `@react-native-firebase/ai` with `GoogleAIBackend`; the Gemini key stays inside Firebase and App Check guards the call). This logic used to be a server function and moved into the app unchanged, apart from the model call:
1. The app reads the last 14 days of `daily_aggregates` and the last 3 plans from Firestore and averages the user's last 14 days into a small set of features (averages, recent trend, days since the last action, bedtime consistency, feed tone).
2. It calls cloud Gemini with the system prompt below, the user's goals, their setup answers if given, how the last plan went (see below), the local time, recent plan titles (to avoid repeats) and those features as JSON.
3. Gemini must answer in a fixed JSON schema: 3 to 5 actions, each with title, goal, minutes, a "why" tied to a real number, a concrete "how", a behaviour-change method and an optional measurable target. It also returns the six check-in limits (below).
4. The answer is checked (no shaming words, minutes 2 to 30, titles 60 characters, targets on the right goal and in range, every limit inside its range). Models are tried in order (`src/plan/ai/models.ts`): `GEMINI_MODEL` (default `gemini-3.5-flash`), `gemini-3.5-flash-lite`, `gemini-3.8-flash`, and last the `gemini-flash-lite-latest` alias, which follows Google's current model so a retirement cannot break the chain. All of them share a 40 s budget (the app waits 45 s): each model gets up to 20 s while the budget lasts, and no model starts with under 4 s left. Timeouts, overload (503) and retired models (404) move on to the next model; only a bad key stops at once. If all fail, a fixed fallback plan is saved with `model: "fallback"` (not final), and the app keeps its offline starter plan.

**When the plan is asked for.** There is no server schedule; the app's sync cycle asks (app start, each return to the app at most every 15 s, pull to refresh, end of setup or log in, connection back). The day is the phone's local date. A day whose tasks already came from a real plan sends no request, and the app uses the real plan already saved in the account (`plans/{day}`) without calling Gemini, so Gemini is called at most once per day when it works. After a fallback the app waits 30 minutes before asking again (`src/sync/planRetry.ts`), so a busy Gemini does not make every return to the app wait for it; pull to refresh on Today asks at once.

### The day-to-day planning loop

```mermaid
flowchart TD
  Open["App opens on a new day"]
  Health["Sync Health Connect"]
  Settle["Settle earlier days<br/>measure each measurable task"]
  Send["Send goals, setup answers,<br/>last plan with results, 7-day history"]
  Server["generatePlan.ts<br/>progression and suggested targets"]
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
| `screen_time_minutes` | at most | Whole-phone screen time from usage stats, leaving out the home screen, System UI and Vera | 60 to 720 |

The planner is asked to give a target to one movement task (when steps were measured) and one screen-time task (when screen time was measured), and to any task whose title states a number. If a plan still leaves the target out, the app takes it from the title (`targetFromTitle`): "Walk 1,500 steps today" becomes a steps target of 1,500, "Keep screen time under 7 hours" a whole-phone limit of 420 minutes, and a limit naming Instagram, YouTube, TikTok or scrolling a `short_video_minutes` limit. Only numbers inside the allowed range are taken, exactly as written.

Under a measurable task, Today shows its progress from today's readings: "150 of 1,500 steps", or "Screen time: 3 h 10 min of 7 h so far" (over the limit: "Screen time: 7 h 20 min, over the 7 h limit").

**Automatic completion** (`src/plan/autoComplete.ts`, `autoDecision.ts`) runs in every app cycle (app start, every return to the app, pull to refresh), before and after the plan request. Nothing runs at midnight on its own:
- An "at least" target is ticked as soon as it is reached.
- An "at most" target can only be judged once its day is over. The next time the app opens, earlier days are measured in full and a met target is ticked at 23:59:59 of its own day, so it counts toward that day's streak.
- The user's own tick is never changed, and unticking an automatic tick stops the app from ticking it again.
- A day without data (no permission, or Health Connect not synced yet) is retried for 2 days, then settled as unknown.
- **Steps come only from apps that share them with Health Connect.** Samsung Health shares steps only after it is allowed to write Steps in Health Connect (App permissions, Samsung Health). A day with no step records at all is stored as no reading, not 0. When no step record has arrived for 3 days, Today shows "No app is sharing steps" on the Steps tile (tapping it opens Health Connect) and Insights explains how to allow it (`stepsShared` in `src/health`).

**What the planner gets about the last plan** (`sync/index.ts`, checked by `progression.ts`):

| Field | Content |
|---|---|
| `previousDay` | The most recent earlier plan day: each task's title, goal, done or not, ticked automatically or not, its target and the measured number |
| `history` | Up to 7 days of planned and done counts |

From these the planner works out in code (`src/plan/ai/progression.ts`):
- **Progression:** `step_up` when every task of the last plan was done, `ease` when not, `start` with no earlier plan.
- **Suggested targets:** a met target gets about 10 % harder and a missed one about 10 % easier, rounded (steps to 500, minutes to 5) and kept in range.

**Unfinished tasks** are replaced by the new plan. Gemini may bring back at most one, smaller and reworded, and never lists what was missed.

**The brainrot limit** comes from the plan. Gemini starts from 10 minutes, goes down to 5 when brainrot or AI-made minutes are high or the box opened often, and up to 20 only when they are already low. The app stores it and pushes it to the native service. Without a cloud plan, `NUDGE_BRAINROT_MIN` from `.env` is used.

**The six plan-set limits.** The plan sets all six check-in limits each day (`src/plan/limits.ts` for the app's own use and `src/plan/ai/limits.ts` for the planner hold the same ranges). Gemini returns them as `daily_video_limit`, `daily_screen_minutes_limit`, `brainrot_limit_minutes`, `long_session_minutes`, `late_night_minutes` and `in_bed_minutes`. The planner clamps every one to its range.

| Limit | Range | Default | What happens at the limit | Plan rule |
|---|---|---|---|---|
| Videos per day | 20 to 300 | 50 | Notification at 80%, at 100%, then each time another 50% of the limit passes (limit 70: at 56, 70, 105, 140) | About 10% under the user's average videos per day |
| Minutes per day in the 3 apps | 30 to 480 | 90 | Notification at 80%, at 100%, then every 30 min over. Checked every 2 min | Same rule from average minutes; days with no reading are skipped |
| Brainrot per session | 5 to 20 | 10 | The brainrot box opens over the feed, once per session, outside the daily cap | Recommended level: 6 at 30+ min a day, 8 at 15+, 12 at 10 or less (and 1 or fewer box openings), minus 1 to 2 for many openings or a rising trend |
| Long session | 10 to 60 | 15 | Notification | Kept unless the data asks; lowered with a screen-time goal |
| Late night (after 23:00) | 5 to 30 | 5 | Notification | Towards 5 with a sleep goal or an irregular bedtime |
| In bed (21:00 to 06:00, lying down) | 5 to 20 | 10 | Notification, once a night | Towards 5 with a sleep goal or when in-bed minutes exceed it |

- **The user's override.** A limit the user changes in Feed is theirs. The app sends the list of those limits (`set_by_user`), the planner returns them unchanged, and a new plan never replaces them. "Use your plan's number" gives a limit back to the plan. Each control shows whether the number came from the user, the plan or the default.
- **Saved to the account.** All six limits, and which ones the user set, are part of the profile (section 6), so they follow the user to a new phone.
- **Older plans.** A plan made before the in-bed limit existed leaves that limit as it is. Any other missing limit means an incomplete answer, and nothing changes.
- **Sleep-in-bed default.** The 10 minute in-bed default comes from Kheirinejad and others 2022 (`src/research/references.ts`), who found every 10 minutes of phone use in bed went with about 9 more minutes awake that night.
- **Without a plan,** the `.env` defaults apply (`NUDGE_BRAINROT_MIN`, `NUDGE_LONG_SESSION_MIN`, `NUDGE_LATE_NIGHT_MIN`).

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
- Set the six limits as described above, and return a limit the user set unchanged.
- Only numbers from the data, no medical claims, no shame, no emoji, never mention specific videos, moods or diagnoses.

## 4a. Lumi, the coach, and its knowledge base

Lumi is a chat coach (route `Lumi`, `src/agent`, full spec in `docs/AGENT.md`). An on-phone router sends each message one of five ways: crisis (a fixed caring reply and a support card with the trusted contact, emergency services and findahelpline.com, no model), private (feelings, Gemini Nano on the phone only), off topic (a scope reply), small talk, and coach (cloud Gemini with 14 tools). Tools that change something (swap a task, set a limit, a reminder, snooze check-ins, remember or forget) only run after the user taps Yes, and guardrails check every reply for medical claims, numbers that are not the user's and links that were not returned by a tool. The conversation and what Lumi remembers stay on the phone.

Science and how-Vera-works questions are answered only from Vera's knowledge base (`docs/KNOWLEDGE.md`):

```mermaid
flowchart LR
  Q[Coach question] --> T[get_research or explain_vera]
  T --> F["kbSearch Cloud Function<br/>sign-in and App Check"]
  F --> E["gemini-embedding-001<br/>Vertex AI, 768 dims"]
  E --> V[("Firestore vector search<br/>kb_chunks, cosine")]
  V --> T
  T -- off, offline, slow or no match --> L["On-phone library<br/>research.ts, app.ts"]
  T --> A[Answer only from the results, with doi.org links]
```

Documents are verified studies (doi.org link required), how-Vera-works topics and the team's own guides. The team adds an article as a markdown file in `knowledge/articles` and runs `npm run kb:upload`; the `kbUpsert` function (admin key only) splits, embeds and stores it.

## 5. Notifications and check-ins

### Check-ins from the accessibility service

These come straight from `WellbeingWatch.kt`, so they work with the app swiped away. The limits are the six from section 4.

| What fires | When | Guards |
|---|---|---|
| Brainrot box | Brainrot or AI-made minutes in one scrolling session reach the brainrot limit (the plan's, else `NUDGE_BRAINROT_MIN`, default 10) | Once per session. Outside the daily cap |
| Long session | Minutes in one session reach the long-session limit (default 15) | Once per session. Counts toward the daily cap |
| Late night | Minutes after 23:00 (until 05:00) reach the late-night limit (default 5) | Once per session. Counts toward the daily cap |
| In bed | Minutes of videos while lying down, between 21:00 and 06:00, reach the in-bed limit (default 10). Uses the phone's gravity sensor (`PostureSensor.kt`) | Once a night. Skips the daily cap |
| Heavy topics | 2 very heavy videos (`NUDGE_DISTRESS_VIDEOS`) | Off in focus mode. Stays on the phone |
| Daily video limit | A heads-up at 80%, a note at the limit (default 50 videos), then one each time another 50% of the limit goes by | Works even with check-ins off. Skips the cap |
| Daily screen time limit | Minutes in the three apps from usage stats, checked every 2 minutes: a heads-up at 80%, a note at the limit (default 90 min), then one every 30 min over | Works even with check-ins off. Skips the cap |

Guards that apply to the long-session, late-night and tone check-ins together:

| Guard | Value |
|---|---|
| Per session | Each type at most once |
| Per day | At most 3 (`NUDGE_MAX_PER_DAY`) |
| Between them | At least 20 min (`NUDGE_COOLDOWN_MIN`) |
| Master switch, per-type switch, pause | Any of them stops the check-in |
| New session | After 10 min away from the three video apps |

The brainrot box, the daily-limit notes and the in-bed note skip the daily cap. Each check-in is sent as Lumi, with the buttons Take a break (opens `vera://breaks`) and Keep going.

### One scrolling session

```mermaid
flowchart TD
  A[User opens Instagram, YouTube or TikTok] --> B[Capture session starts, badge shows]
  B --> C[Each video: text, screenshot, labels]
  C --> D{Brainrot minutes this session >= brainrot limit?}
  D -- yes, first time this session --> E[Brainrot box over the feed]
  E -- Take a break --> F[Breaks hub, Lumi's pick]
  E -- Keep watching --> C
  D -- no --> G{Videos or minutes today >= 80% / 100% / over?}
  G -- yes --> H[Limit notification]
  G -- no --> I{Session >= long-session limit, or after 23:00 >= late-night limit, or in bed >= in-bed limit?}
  I -- yes, within the cap of 3 a day and 20 min apart --> J[Lumi notification: Take a break or Keep going]
  I -- no --> C
  B --> K[User leaves the app: session ends after 10 min away]
```

### The streak

The streak is replayed from scratch every time the app runs, from the days that have at least one finished task (`src/streak/streakEngine.ts`, pure and unit tested). It does not matter whether the app was opened on a day: a day with no task done, or with no tasks at all, counts the same.

| Rule | Value |
|---|---|
| A day counts | At least one task done that day. Finishing all of them adds nothing extra |
| The streak | Counted days in a row |
| A freeze | Earned for every 7 counted days in a row; at most 2 held. The streak card always shows "N of 2 freezes" |
| A missed day, with a freeze | The freeze covers it automatically; the streak is kept. That day shows a rose circle with a snowflake. No repair window opens |
| A missed day, with no freeze | The streak pauses. The next 2 calendar days are the repair window: one task in it brings the streak back, the missed days count as repaired and the comeback day adds one. Lumi says "Do one small action today to bring back your N days" |
| The window closes with nothing done | The streak goes to 0 on the next day. The longest streak and total active days are kept |

Example: a 10-day streak on Sunday with one freeze. Missing Monday uses the freeze (still 10). Missing Tuesday too pauses it, with Wednesday and Thursday to repair. With nothing done by the end of Thursday, it is 0 on Friday. A task on Tuesday instead gives 11.

Tasks are never created for a day the app was not opened, so no data (steps walked that day) can tick one. Notifications are scheduled 6 days ahead, so the reminders and repair notes still come without opening the app.

**Explaining it in the app.** The streak card has a "Learn more" button at the top right, and the freeze chip at the top left opens the same sheet: "How your streak works" (`ui/StreakInfoSheet.tsx`, a bottom sheet from `ui/InfoSheet.tsx`). It says what the user's own streak is doing now (`src/streak/streakInfo.ts`, unit tested): the freezes held and how many more days in a row earn the next one, or, while paused, by which day one task brings it back. Then the four rules in plain words, a short example and what each circle means. Every number in it comes from the engine's constants (`FREEZE_EVERY`, `MAX_FREEZES`, `REPAIR_WINDOW_DAYS`), so the explanation cannot drift from the code.

**The week row on the streak card** (`ui/StreakHero.tsx`, circles drawn by `ui/StreakDot.tsx`):

| Day | Circle |
|---|---|
| All tasks done | Solid brass with a tick |
| Some done | One segment per task, brass for each done |
| Today | Always its segments, all faint until a task is done, and a small brass dot below to mark today. Brass only ever means done |
| Nothing done, before the user started, or in the future | An empty, see-through circle |
| Freeze used | Solid rose with a snowflake |
| Repaired | An empty circle with a rose ring |

### Streak notifications

`src/streak/notificationPlan.ts` builds these like Duolingo does: one action keeps the streak, and the "keep going" and "plan still open" notes cover the rest of the plan once the day already counts. They are scheduled with Android alarms, so they fire even if the app is closed and are re-armed after a reboot. They look 6 days ahead and are projected with the streak engine as if nothing more gets done, so "at risk" and "repair" only appear when true.

| When | Condition | Message |
|---|---|---|
| Usual time (median of the last 7 finishes, else 19:00) | Nothing done today | Reminder with today's first action |
| 21:30 | Nothing done and the streak is above 0 | Streak at risk |
| 2 hours after the first action (not before the usual time, and only if before 21:30) | 1 of N done | Momentum, such as "1 down, 2 to go" |
| 21:30 | Some but not all done | "x of N done today" |
| 09:00 | Freeze used, or streak paused | Freeze or repair note |
| 11:00 | Away for 2 or 5 days | Gentle come-back note |
| Usual time | New user, days 1 and 2 only | Invite |

| Limit on these | Value |
|---|---|
| Per day | At most 2 (`MAX_REMINDERS_PER_DAY`) |
| Quiet hours | 22:00 to 08:00 |
| Each type | Has its own switch in Settings |

Every notification speaks as Lumi, with action buttons.

**The brainrot box** (`BrainrotBox.kt`) is the app's main check-in. When the session's brainrot minutes reach the limit, a card with Lumi opens over Instagram, YouTube or TikTok and blocks the feed until the user picks one of two buttons:

| Button | Result |
|---|---|
| Take a break | Closes the box and opens the Breaks hub (`vera://breaks`), where Lumi suggests a game (section 5a) |
| Keep watching | Closes the box |

The card shows the session's brainrot or AI-made minutes, the limit, and why 10 minutes is the starting point: in Chiossi et al. (CHI 2023, 60 adults), 10 minutes of TikTok lowered how often people remembered a planned task from 80 % to 49 %, and a review of 71 studies (Nguyen et al., Psychological Bulletin 2025) links heavy short-video use with weaker attention and self-control. It is an accessibility overlay, so it needs no extra permission. It closes when the user goes to another app or the service stops. If it cannot open, for example because no target app is in front, a notification is sent instead.

A video counts toward the level when it is brainrot or AI-made (`Labels.isRot`). Minutes count when a video is stored and again when a model relabels it later (`WellbeingWatch.onRelabel`), so brainrot or AI found by Gemini Nano also counts toward the session level and can open the box. A session ends after a 10 minute gap.

All thresholds have a default in `.env`.

## 5a. Breaks with Lumi

A break is a short game that gives the user something else to do with their hands and eyes after scrolling. The app calls them breaks, never brain training. Each game links to the verified studies behind it (`src/breaks/catalog.ts`, `docs/RESEARCH.md`). The code is in `src/breaks`: `engine.ts` holds the pure functions (suggestion, level, round), so it has unit tests and no I/O.

### The four games

| Game | What the user does | About |
|---|---|---|
| Moss Blocks | Fit falling pieces into a grid and clear rows toward a target | 3 min |
| Breathe with Lumi | Follow a slow breathing guide (4 s in, 6 s out) | 2 min |
| Stretch break | Three guided stretches, each held with a countdown | 2 min |
| Find Lumi | Find Lumi and hidden items in a desert scene | 1 min |

### Which game Lumi suggests

`suggestBreaks` adds points per game from the user's own numbers. The highest score wins, and the two strongest reasons are shown with the measured number behind each.

| Situation | Game | Points |
|---|---|---|
| Session brainrot at or above the limit (at half the limit: half the points) | Moss Blocks | +3 (+1.5) |
| Videos today at 80% or more of the limit | Moss Blocks | +1.5 |
| Session 15 min or longer (8 min: half) | Stretch | +3 (+1.5) |
| Screen time at 80% or more of the limit | Stretch | +1.5 |
| Movement goal | Stretch | +0.5 |
| Late night, 23:00 to 05:00 | Breathe | +4 (Moss Blocks -3, Stretch and Find Lumi -1) |
| Sleep goal and after 21:00 | Breathe | +2.5 |
| Always | Breathe +0.5, Find Lumi +0.3 | |
| Session 10 min or longer with 5 or more brainrot minutes | Find Lumi | +2 |
| Never played | That game | +0.4 |
| Usually finished (70% or more of the last 8 rounds) | That game | +1.2 x rate |
| Finished under 70% | That game | +2 x (rate - 0.5) |
| Played last time | That game | -1.5 |

### Before every game

Starting any break first opens its intro (`src/breaks/ui/BreakIntro.tsx`): what it is, numbered steps on how to play, this round's goal with its real numbers (from the round the engine built, `roundGoal` in `present.ts`), a note that stopping early still counts, and the research behind it. Nothing is timed or stored until the user taps Start; closing the intro stores nothing.

### Levels and rounds

Each game has a level from 1 to 10, starting at 2. The level is a staircase over the game's last 20 rounds: a round scored 0.7 or more raises it by one, a quit or a round with nothing done lowers it by one. Late at night every game except Breathe is eased by 2. Every round is built fresh from a random seed.

| Game | Round at a given level |
|---|---|
| Breathe | 5 + level breaths, at most 12. 4 s in, 6 s out |
| Stretch | 3 stretches, held 20 s + 5 s for every 3 levels, at most 40 s. At night only gentle seated stretches |
| Find Lumi | 2 + level/2 hidden items, at most 7, in 60 s. The items shrink as the level rises |
| Moss Blocks | A 6 x 6 grid (7 from level 4, 8 from level 8). Target of 2 + level/2 rows, at most 8. Some cells start filled. Harder pieces from level 3 and from level 7. 180 s |

### History

Every round is saved on the phone in the `break_sessions` table, and copied to the account's `break_sessions` collection in Firestore (owner-only, `src/sync/breaks.ts`): after each break, in every sync cycle (the last 7 days) and before logging out. Logging in restores the last 180 days, so the levels and "Your recent breaks" carry over to a new phone. Only the game, times, level, score and what opened it are stored.

| Column | Meaning |
|---|---|
| `game` | `oasis_blocks`, `breathe`, `stretch` or `find_suki` |
| `started_at`, `duration_s` | When it started and how long it lasted |
| `completed` | 1 if finished, 0 if the user quit |
| `level` | The level of that round |
| `score` | 0 to 1 (rows cleared of the target, items found, breaths done) |
| `trigger` | Where the user came from: box, notification, today or tab |

### Where breaks start

| Entry point | What happens |
|---|---|
| Brainrot box, Take a break | Opens `vera://breaks` on the Breaks hub (the app registers the `vera://` link, see `linking` in `App.tsx`) |
| Lumi's notifications, Take a break | Same link, with the trigger `notification` |
| Today, "Breaks with Lumi" | Lumi's pick plus 3 shortcuts to the other games |
| Breaks tab | The hub inside the tab bar. A game opens with the trigger `tab` |

## 5b. Daily Quran verse

An optional verse for Muslim users. It is off by default.

| Item | Value |
|---|---|
| Opt-in | A user chooses "Yes, show me a verse" in the setup step after Readiness, or turns it on in Settings under "For Muslim users". The setting is `faithVerse`, default `false` |
| Privacy | The preference (show verses or not) is saved to the account's profile once answered, so another phone knows it (`src/sync/profileMap.ts`). It is never sent to Gemini and never in notifications. Which verses were shown (the history) stays on the phone |
| Text | A curated list of up to 35 verses in 8 themes (calm, moderation, speech, gratitude, hope, patience, time, rest) in `src/faith/verses.ts`, generated by `scripts/make-verses.mjs` and checked word for word |
| Sources and license | Arabic from the Tanzil Quran Text (Uthmani, version 1.1), CC BY 3.0, copied verbatim, with Tanzil's notice kept. English translation by Pickthall (1930), public domain. The Arabic is shown in the Amiri font (OFL) |
| How a verse is picked | `pickVerse` in `src/faith/pick.ts`, from today's data, first match wins: high brainrot (theme time), after 21:00 (rest), streak paused (patience, then hope), all actions done (gratitude), sleep goal (rest). Otherwise the theme rotates by day. The code only picks a verse; it never writes or changes verse text |
| Fixed for the day | The first pick of the day is stored and kept, using a seed from the day |
| No repeat | A verse shown is not shown again for 14 days (30 days of history kept) |
| Where it shows | The Today card; the Breathe and Stretch result screens, where the verse comes first, right under Lumi's line, and the result card follows; and one English line in the brainrot box |
| Verse screen | Tapping the verse card on Today or after a break opens `VerseScreen` (route `Verse`, link `vera://verse/<key>`): the verse full screen on a night sky drawn in code (`src/faith/ui/NightSky.tsx`), the Arabic, the English and the reference, with the recitation below |
| Recitation | Mishary Rashid Alafasy, one file per ayah (44 ayat plus the basmala, 64 kbps, about 5 MB), bundled in `assets/recitations/` by `scripts/make-recitations.mjs` from EveryAyah (`everyayah.com/data/Alafasy_64kbps/`). Every file matches EveryAyah's published MD5 checksum and is copied unchanged; `--check` verifies the bundled files. The basmala is recited before the first ayah of a surah, from EveryAyah's `001001.mp3`, as Quran apps do |
| License of the recitation | **Not stated by the source.** EveryAyah publishes no license or terms for redistributing its files. Permission from the Quran.com / Quran Foundation team is needed before any public release |
| Player | `expo-audio` playlist, one track per ayah, shown as one passage (`src/faith/player.ts`, unit tested): play and pause, back and forward 5 s, a bar to tap or drag, elapsed and total time. The ayah being recited is highlighted. It starts on its own, except when the phone is on silent or vibrate (ringer mode from the native module): then it waits for play. It pauses when the app leaves the screen and stops when the screen closes. No microphone permission and no background playback (`app.json` plugin options) |
| Recitation privacy | The files are on the phone, so playing a verse sends nothing anywhere |

## 6. Accounts and sign-in

Vera needs a way in before setup. There are two: an account with **email and password** through Firebase Auth, or **guest mode**, an anonymous Firebase user. An account works as soon as it is created: there is no email confirmation step and no confirmation link. There is no social sign-in and no password reset in the app yet. Builds without a `google-services.json` (development) have no accounts and go straight to setup.

### Pieces and where they run

| Piece | Where | Job |
|---|---|---|
| Firebase Auth | Firebase cloud | Stores accounts and password hashes, issues the sign-in tokens |
| `@react-native-firebase/auth` | Phone | Signs in, keeps the saved session on the phone and refreshes it when it can, so the app opens offline too |
| `AuthProvider` | Phone (`src/auth/AuthProvider.tsx`) | One source of truth for signed in or out: continue as guest, sign up, log in, log out, change password, delete account |
| Firestore | Firebase cloud | Holds each user's data under `users/{uid}` (below) |
| Task and break sync | Phone (`src/sync/actions.ts`, `src/sync/breaks.ts`) | Saves tasks (done or not) and breaks to `user_actions` and `break_sessions`; restores them after logging in |
| Phone memory and phone steps | Phone (`src/auth/phoneMemory.ts`, `src/auth/phoneSteps.ts`) | Keeps this phone's own settings per account through a log out; shows only the setup steps that still need the user |
| Firestore rules | Firebase (`firestore.rules`) | A signed-in user (a guest too) can read and write only `users/{their uid}` and what is under it. Everything else is closed |
| App Check | Phone and Firebase (`src/firebase/init.ts`) | Proves the calls come from the real app: Play Integrity for builds from Google Play, the debug provider for development and for a sideloaded APK (`APP_CHECK_DEBUG` and `APP_CHECK_DEBUG_TOKEN`, registered in the Firebase console) |

### Where the data lives in Firestore

| Path | Holds |
|---|---|
| `users/{uid}` | The profile (below) |
| `users/{uid}/daily_aggregates/{day}` | Daily totals |
| `users/{uid}/plans/{day}` | The day's plan and the model that wrote it |
| `users/{uid}/user_actions/{id}` | Daily tasks and their done state |
| `users/{uid}/break_sessions/{id}` | Breaks |

### Where the app starts

| State | First screen |
|---|---|
| No `google-services.json` in this build | Welcome, then setup without accounts (Today once set up) |
| Signed out | Welcome: Create account, I have an account, or Continue as a guest |
| Signed in (or guest), setup done on this phone | Today |
| Signed in (or guest), setup not done | Setup from the goals |

### Guest mode

**Continue as a guest** calls `signInAnonymously`. The guest is a real Firebase user with its own user id, so plans, daily totals and sync all work.

| Step | What happens |
|---|---|
| Save your progress | In Settings, Account. The guest adds an email and password. The app calls `linkWithCredential`, so the account **keeps the same user id** and every plan and total stays |
| Becomes a full account | At once. The app reloads the user and the guest is now an email account |
| Create account on Welcome | Same upgrade if a guest session already exists |
| A failed upgrade | A typo, a dropped connection or a refused address never signs the guest out. The guest stays signed in and sees the reason |

### Sign up and log in

```mermaid
sequenceDiagram
  participant U as User
  participant A as App (AuthProvider)
  participant S as Firebase Auth
  participant DB as Firestore (rules)
  U->>A: email and password
  A->>S: createUserWithEmailAndPassword (or linkWithCredential for a guest)
  S-->>A: signed in at once, user id
  A->>DB: save my profile
```

Log in uses `signInWithEmailAndPassword` and reads the profile back instead.

```mermaid
flowchart TD
  A[Welcome] --> B[Continue as a guest]
  A --> C[Create account]
  A --> D[Log in]
  B --> E[Anonymous user, setup, Today]
  E --> F[Settings: Save your progress]
  F --> I[Same user id, plans kept, now an email account]
  C --> K[Account ready at once, setup from the goals]
  D --> J[Profile, tasks and phone settings restored]
  J --> L[Only the phone steps still needed: verse, permissions, model, apps]
  L --> M[Today, with every tick as it was]
```

After sign-in, `routeAfterAuth` (`src/auth/afterAuth.ts`) decides where to go:
- **Setup already finished on this phone:** straight to Today. A guest who saves their progress keeps their plans and totals, because the user id does not change.
- **Log in with a finished profile** (a new phone, a reinstall, or after logging out):
  - Goals, answers and portable settings come back from the profile (`users/{uid}`).
  - The last 90 days of tasks, each with its done state, and their plans come back from `user_actions` and `plans` (`pullActions` in `src/sync/actions.ts`), then the streak is replayed from them.
  - The breaks of the last 180 days come back from `break_sessions` (`pullBreaks`), so levels carry over.
  - The verse preference comes back with the profile when it was answered on any phone.
  - This phone's own settings come back from its memory of this account (`src/auth/phoneMemory.ts`): data sources, Health Connect types, Wi-Fi only and the verse history (plus the verse preference for an account whose profile does not have it yet). They never leave the phone. With no memory (a new phone), the Health Connect types are read from the grants Health Connect still holds.
  - Then only the phone steps that still need the user are shown (`src/auth/phoneSteps.ts`): the verse step until it is answered, Permissions until every permission is allowed, Model until Gemini Nano is on the phone (or the phone cannot run it), Apps only when an app is switched off. With none left, the user lands on Today.
- **First setup:** the same phone steps, except Apps is always shown so the user picks their apps.
- **Otherwise:** setup from the goals.

Checks before sending (`src/auth/validate.ts`): an email that looks like an address, and a password of at least 8 characters on sign up. Firebase errors become plain messages:

| Case | When |
|---|---|
| Wrong email or password | Log in fails |
| Already registered | Sign up with an address that has an account |
| Invalid email | Firebase refuses the address |
| Weak password | Firebase refuses the password |
| Too many tries | Firebase's `too-many-requests` |
| Sign-ups off, guests off | The provider is off in Firebase Authentication. Guests see "Guest mode is switched off right now" |
| Log in again | Deleting the account needs a recent login (`requires-recent-login`) |
| No connection | Network error |

A guest never loses their session to one of these errors.

### The profile

The profile is the `users/{uid}` document (owner-only). It holds what follows the user to a new phone. The mapping is in `src/sync/profileMap.ts`.

| Saved to the profile | Stays on the phone |
|---|---|
| Goals, setup answers, language | Data sources (capture, usage, health) |
| Reminder time, quiet hours, notification types | Health Connect choices |
| All six limits, the plan's numbers and which limits the user set (section 4), check-in switches | The selected model, Wi-Fi only |
| Whether setup was finished | The verses already shown (no-repeat history) |
| The Quran verse preference, once answered (section 5b) | |

The app saves the profile 1.5 seconds after any of these settings changes (`AppState.update`), which includes finishing setup. It reads the profile back after log in. Values read back are checked one by one, and anything malformed is skipped. The verse preference is left out until the question is answered, so a default "off" is never saved as an answer.

Besides the profile, the account holds the user's plans and daily totals, every daily task with its done state (`user_actions`, `src/sync/actions.ts`) and every break (`break_sessions`, `src/sync/breaks.ts`). The "Stays on the phone" column is kept per account in the local `phone_memory` table through a log out (`src/auth/phoneMemory.ts`), so logging back in on the same phone needs no setup again.

### Every request after sign-in

- Firebase attaches the signed-in user to every Firestore call.
- The Firestore rules turn it into `request.auth.uid`, so no request can read or change another user's data.
- The values in `google-services.json` only name the project. They are not secrets and grant nothing beyond what the rules allow. App Check adds a check that the call comes from the real app.
- Firebase refreshes the sign-in by itself while the app is in use. Offline, the saved session still opens the app, and the sync waits.

### Account actions in Settings

| Action | What happens |
|---|---|
| Change password | `updatePassword` while signed in |
| Log out | Saves the last 4 days of tasks and the last 7 days of breaks to the account and remembers this phone's own settings for the account first (when the save fails, for example offline, it stays signed in and says so; a guest is not held back). Then clears this phone's personal data (tasks, plans, streak, settings, captured videos, Evals rows, thumbnails, pending notifications), signs out, back to Welcome |
| Delete account | Runs on the phone, with no server function. It deletes the user's documents in `daily_aggregates`, `plans`, `user_actions` and `break_sessions`, then the profile document, then the Firebase user. Only then is the phone wiped. If a step fails, the account may be partly deleted; a stale login makes the last step ask the user to log in again, and a retry finishes the job |

### Firebase settings

| Setting | Value |
|---|---|
| Authentication, Email/Password provider | On |
| Authentication, Anonymous provider | **On** (guest mode needs it) |
| Minimum password length | 8 in the app (`MIN_PASSWORD`); Firebase's own minimum applies too |
| Firestore | Rules from `firestore.rules` and indexes from `firestore.indexes.json`, deployed with `firebase deploy --only firestore` (`firebase.json`) |
| Firebase AI Logic | On, with the Gemini Developer API |
| App Check | Play Integrity for Google Play builds; debug tokens for sideloaded builds |
| `google-services.json` | Package `com.resumepoc.app`, in the repo root, git-ignored. Each developer supplies their own from the Firebase console |

Anonymous sign-ins let anyone with the app create a user. Vera adds no rate limit of its own beyond App Check and Firebase's defaults.

### Build notes

`plugins/withKotlinMetadataSkip.js` skips Kotlin's metadata version check in every module, because Firebase's current Android libraries are built with Kotlin 2.4, newer than the Kotlin this Expo SDK compiles with. Remove it once Expo moves to Kotlin 2.4 or newer. The full Firebase setup steps are in the README.

## 7. Privacy in one table

| Data | Where it lives | How long |
|---|---|---|
| Screenshots | phone memory; while a video waits for Vera to open, Vera's private no-backup storage (`FrameStash`) | seconds, deleted after labelling; saved ones once labelled, on Delete captured data, or after 24 h at the latest |
| Captions and OCR text | phone (`sukoon.db`) | 14 days |
| Labels and daily totals | phone | kept |
| Gemini Nano | Android (AICore), shared by every app on the phone. Not in Vera's storage | managed by Android |
| Evals rows (timings and short model answers) | phone (`sukoon.db`) | newest 5000, until cleared |
| Account email and password hash | Firebase Auth; the app never stores the password | until the account is deleted |
| Login session | phone, kept by the Firebase Auth SDK | until log out |
| Goals, setup answers, portable settings | your `users/{uid}` profile document in Firestore, owner-only, plus the phone | until the account is deleted |
| Daily tasks (title, goal, the planner's why and how, done or not and when, the target and its measured number) | `user_actions` in Firestore, owner-only, plus the phone. Saved on every tick and every sync cycle, restored after logging in | until the account is deleted |
| Daily totals (no distress) | Firestore, behind the security rules | until the account is deleted |
| Plan text | Firestore and phone | kept |
| Daily verse preference (show or not) | the account's profile once answered, plus the phone. Never sent to Gemini, never in a notification | until the account is deleted |
| Verses already shown (no-repeat history) | phone only (`kv`, and `phone_memory` through a log out) | until the account is deleted from this phone |
| Phone settings remembered per account (data sources, Health Connect types, Wi-Fi only, the verse history) | phone only (`phone_memory`), kept through a log out so logging back in needs no setup again | until delete account |
| Break history (`break_sessions`: game, times, level, score, what opened it) | Firestore, owner-only, plus the phone | until the account is deleted |
| Guest data (an anonymous Firebase user) | The same as a signed-in user: totals and plans in Firestore behind the security rules, the session kept on the phone. No email is stored | until the account is deleted. Saving progress adds an email to the same user |
| Plan requests to Gemini | Daily totals and allowlisted setup answers only, sent through Firebase AI Logic. Never captions, screenshots or app content | not stored by the app |
| Lumi conversation and what Lumi remembers (up to 20 notes) | phone only (SQLite) | until cleared, log out or delete account |
| Lumi coaching requests | the message, recent turns and a numbers snapshot, to cloud Gemini through Firebase AI Logic. Feelings and crisis messages never go | not stored by the app |
| Knowledge-base searches | only the question a tool passes, to the `kbSearch` function | not stored |
| Someone you trust (name and number) | phone only (`kv`, and `phone_memory` through a log out). Never synced, never in a prompt | until removed or delete account |

**Delete account** in Settings deletes the account and everything stored in it, then this phone's data. **Log out** clears this phone's personal data but keeps the account. Gemini Nano runs only on the phone (`ONLY_ON_DEVICE`, checked on every answer), so screenshots and captions never leave it for classification. Android keeps Gemini Nano itself; Vera does not delete it.

## 7a. Release signing

The release keystore lives outside the repo, in the developer's own `~/.gradle/gradle.properties`, under the property names `SUKOON_UPLOAD_STORE_FILE`, `SUKOON_UPLOAD_STORE_PASSWORD`, `SUKOON_UPLOAD_KEY_ALIAS` and `SUKOON_UPLOAD_KEY_PASSWORD`. The passwords are never written in the repo, the docs or the logs.

`plugins/withReleaseSigning.js` is an Expo config plugin. At prebuild it adds a `release` signing config to `android/app/build.gradle` (the `android/` folder is generated and git-ignored) and points the release build type at it. Running prebuild twice adds nothing twice.

| Situation | Result |
|---|---|
| `SUKOON_UPLOAD_STORE_FILE` is set and the file exists | The release build is signed with the release key |
| It is missing (teammates, CI) | The release build falls back to the debug key, so it still builds, and Gradle prints a warning |

A build signed with the debug key is for testing only.

## 8. Test results on a real phone

These are earlier measurements of capture and the keyword rules, kept for history. They were not measured on every phone. Use the Evals screen (section 3.11) for current numbers on a given phone.

Phone: Realme RMX5303, Android 15, 8 GB RAM. 48 captures from Instagram, YouTube and TikTok, labelled by hand and scored with `EvalReceiver` (run with `adb shell am broadcast -n com.resumepoc.app/expo.modules.accessibilityreader.EvalReceiver`).

The run was stopped after 32 of the 48 captures to save time. 21 of the 32 were real videos and were scored.

| | Before the fixes (first 8) | After the fixes (32 captures, 21 videos) |
|---|---|---|
| Non-video screens skipped | not filtered (13 of 48 were login, onboarding or menus) | 32 of 32 correct |
| Keyword rules topic | every video "late night" because of a time rule | 12 of 21 (57 %) |
| Keyword rules tone | | 20 of 21 (95 %) |

**Fixes behind these numbers:** app chrome stripped from the text, non-video screens skipped (and not counted toward the video limit), ads labelled without a model, and the rules' late-night override removed (time of day is tracked separately).

### When Android restarts the service

The model queue and the list of recently seen reels live in memory, so each is backed by storage:

| Situation | What happens |
|---|---|
| Restart with videos waiting for the model | On start, and whenever Vera is opened (section 3.9), rows from the last 24 h still marked `queued` (at most 30, longest watched first) are queued again from their stored text and saved screenshots |
| Restart while the model was on a video (`model_running`) | That video gets one more try (`model_retry`) |
| The retry dies too | Marked `model_failed`; it keeps its instant label, so one bad video cannot crash the service in a loop |
| Waiting longer than 24 h, no model, battery low, or dropped from a full queue | Keeps its instant label (`rules`) instead of waiting forever |
| Reopening an app on a reel seen before the restart | Still caught as a rewatch: the last 5 reel keys per app are saved in a private file (`sukoon_recent`), wiped with "delete all data" |
| The reel on screen when the service died | It was not stored yet, so it is counted once when capture resumes; only the seconds before the restart are lost |
| Work arrives after the service stopped (a model answer, a late screenshot) | It is dropped instead of crashing the app; seen when the service was turned off while a model was busy |
| A system settings screen is missing on the phone | The button opens Vera's app info page instead of crashing |

Tested on the phone by killing the process during scrolling (4 waiting videos recovered and labelled) and twice during one video's model call (`model_running`, then `model_retry`, then `model_failed`).
