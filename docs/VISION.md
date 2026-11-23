# Vision: screenshots as an input

How the screenshot path works, what it costs, and what to ship.

> **What the app actually ships:** Gemini Nano on the phone, through Firebase AI Logic in on-device-only mode (see `ARCHITECTURE.md`, section 3). This page is the earlier research on SmolVLM2 through llama.cpp, kept as a record of how the screenshot idea was tested. SmolVLM2, llama.cpp and the GGUF files are no longer in the app, and the model sizes, timings and file names below describe that earlier build. The ONNX text classifier and the fusion step described below were never in this app.

## The decision, and why

You have a handful of captures, not thousands of labelled screenshots. That
rules out training a vision model: a CNN on a few dozen frames memorises them
and generalises to nothing. So the screenshot is read by a **pretrained
vision-language model**, which needs zero training data, and its output is fused
into the score from the trained text model.

This is a deliberate split of responsibilities:


| Component                   | Trained on                   | Size                     | Job                                                   |
| --------------------------- | ---------------------------- | ------------------------ | ----------------------------------------------------- |
| Text classifier (ONNX INT8) | synthetic text, 8000 windows | 261 KB                   | score the session from accessibility text + behaviour |
| VLM (GGUF Q8_0)             | pretrained, zero-shot        | 1.80 GB + 0.81 GB mmproj | read the screenshot                                   |
| Fusion (log-odds nudge)     | nothing, 3 parameters        | 0                        | combine them                                          |


The text model is the validated part. The VLM is the part that sees. Fusion
keeps the validated part in charge and lets the seeing part adjust it within
bounds.

## Model choice: SmolVLM2-2.2B

Tested on your `frame.jpg` (a Makli Hills travel short):


| Model         | Size fp32 | Verdict on your frame                                              | Usable? |
| ------------- | --------- | ------------------------------------------------------------------ | ------- |
| SmolVLM-256M  | 1.03 GB   | "Documentary" + "viral" 0.81 + "meme" 0.73, mutually contradictory | No      |
| SmolVLM2-2.2B | 8.5 GB    | short-form, meme, clickbait, no face, no overlay text              | Yes     |


The 256M model is too small to hold a consistent view of one image. The 2.2B
gives coherent, useful answers. Do not go below 2B for this task.

## Quantized artifacts (built and verified)


| File                                              | Size    | What                 |
| ------------------------------------------------- | ------- | -------------------- |
| `gguf_out/SmolVLM2-2.2B-Instruct-Q8_0.gguf`       | 1.80 GB | language model, Q8_0 |
| `gguf_out/SmolVLM2-2.2B-Instruct-mmproj-F16.gguf` | 0.81 GB | vision tower, F16    |


Total **2.61 GB**, inside your 3 GB budget. F16 original was 3.38 GB, so Q8_0 is
53.2% of it.

Verified working: `llama-mtmd-cli` with both files correctly describes your
frame as "a cartoonish wooden statue of a man holding a baseball bat" and
answers the classification prompts coherently.

If you want smaller, `--quant Q4_K_M` lands near 1.4 GB total. Q8_0 is the right
default for a classifier because the probabilities must stay calibrated; Q4_K_M
will shift them.

## Two performance findings that matter

**1. Tiling is pure waste for scene classification.** SmolVLM2 splits an image
into up to 13 tiles by default, producing 1107 input tokens for one screenshot.
Disabling `do_image_splitting` and capping the long edge at 384 drops that to 107
tokens. On this machine a forward pass went from **24.2s to 3.68s**, and the
answers got *better*: with tiling on it claimed a human face was present in a
photo of a wooden statue; with tiling off it correctly said no. Tiling exists
for dense document OCR. Turn it off.

**2. Batch the questions.** All six visual questions about one image run in a
single forward pass, amortising the vision encoder. Six questions cost 14.1s
batched versus 6 × 3.68s = 22s sequential.

Combined: **136.8s → 14.1s per screenshot**, a 9.7x speedup, with better
answers.

## How the VLM is used: constrained scoring

Asking a small VLM "rate this 0-10" produces garbage. SmolVLM-256M answered
"Low-effort" to a numeric question. Free generation is also slow, since every
answer token is a full forward pass.

Instead the model's next-token logits are read over a two-candidate set:

```
"Is this a meme or a real scene? Answer with one word."
  candidates: ("meme", "real")
  -> softmax over the two first-token logits -> P(meme) = 0.61
```

One forward pass, a calibrated probability, and no way to emit an off-format
answer. This is the standard way to use a generative model as a classifier.

### The visual questions


| Feature          | Question                                            | Rot-leaning answer |
| ---------------- | --------------------------------------------------- | ------------------ |
| `v_meme`         | meme or real scene?                                 | meme               |
| `v_clickbait`    | clickbait or ordinary footage?                      | clickbait          |
| `v_overlay_text` | is there large overlaid text?                       | yes                |
| `v_faces`        | is a human face prominent?                          | yes                |


`v_meme` and `v_clickbait` are averaged into `rot_signal`. `v_overlay_text` and `v_faces`
are descriptive, not rot-leaning, so they are excluded from the aggregate but
still reported for explanation. Short-form vs documentary and low-effort vs
substantive were dropped: they barely moved the score.

## Fusion: how the screenshot affects the score

```
logit_final = logit_text + w * (visual_signal - 0.5)
```

- `w = 0` recovers the text model exactly. The VLM can never make things worse
than the baseline you validated.
- The shift is capped at ±1.5 log-odds, so a confidently wrong VLM cannot
override a confident text model.
- Monotone in the visual signal: a more rot-looking frame always means a higher
final score, which is what you want when explaining a flag.

Default `w = 1.0`. **This is a guess, not a fitted value.** Once you have ~100
labelled windows with screenshots, run `fuse.calibrate_weight()` and use what it
returns. If the sweep says `w = 0`, the VLM is not adding information on your
data and you should keep it for explanation only.

Worked example on your capture: text 0.9952, visual 0.8230, fused 0.9965. The
VLM agreed the frame looks like short-form clickbait, so it nudged the score up
slightly. It did not drive the verdict; the text did.

## Running it

```powershell
$env:PYTHONPATH="src"

# text only
python -m brainrot.infer --run runs/final --input samples/user_sample.jsonl

# with the screenshot path
python -m brainrot.infer --run runs/final --input samples/user_sample_img.jsonl --vlm

# turn the VLM's influence off without removing it
python -m brainrot.infer --run runs/final --input samples/user_sample_img.jsonl --vlm --fusion-weight 0
```

The capture side attaches screenshots with any of these keys per event:
`imagePath`, `screenshot`, `image`, `framePath`, `thumb`. Relative paths resolve
against the JSONL's own directory.

VLM scores are cached in `<run>/vlm_cache.json` keyed by absolute path + mtime,
so re-running does not re-score the same frame.

## Building the GGUF yourself

```powershell
python make_gguf.py --model HuggingFaceTB/SmolVLM2-2.2B-Instruct `
    --out gguf_out --quant Q8_0 --llama-cpp E:\Vitality\vqwen-mobile\llama.cpp
```

It converts the language model and the vision tower (mmproj), quantizes, and
writes `gguf_report.json`. Requires a llama.cpp checkout with
`convert_hf_to_gguf.py` and a built `llama-quantize`.

Test it:

```powershell
llama-mtmd-cli -m gguf_out\SmolVLM2-2.2B-Instruct-Q8_0.gguf `
  --mmproj gguf_out\SmolVLM2-2.2B-Instruct-mmproj-F16.gguf `
  --image frame.jpg -p "Is this a meme or a real scene? Answer with one word." -n 8
```



## On-device

Two deployment shapes, pick by what the phone can afford:

**A. VLM on device (2.61 GB, best quality).** Bundle both GGUFs, run through
llama.cpp's Android/iOS bindings. Needs a phone with 4+ GB free RAM. Latency on
a mid-range Snapdragon will be seconds per screenshot, so score one frame per
window, not every frame.

**B. VLM server-side, text model on device (261 KB on device).** The phone runs
the ONNX text model continuously and uploads one screenshot per flagged window
for the VLM to adjudicate. Much cheaper on battery, and the VLM only runs where
it changes the answer. This is what I would ship first.

Either way the on-device contract for the text model is unchanged: see
`MOBILE_DEPLOYMENT.md`. The visual features are not part of the ONNX graph, so
the 261 KB model and its tokenizer port are exactly as documented there.

## What is not validated

Be clear-eyed about this:

- **The VLM's accuracy on your task is unknown.** It has never been evaluated
against labelled brain-rot data. Its answers on your one frame are plausible,
not proven.
- **The fusion weight is a guess.** Fitted only when you have labelled data.
- **The six questions are my design, not a validated instrument.** They are
reasonable proxies for rot. If you find a question that does not discriminate
on your data, drop it and retrain nothing: the text model does not depend on
them.
- **One frame is not a test set.** Everything above rests on a single
screenshot. Collect 100, label them, and run `calibrate_weight()` before
trusting any of this in production.

The honest summary: the text model is measured, the vision path is engineered
and working, and the combination is reasonable but unproven. That is the true
state of it.