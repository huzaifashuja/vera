package expo.modules.accessibilityreader

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Developer tool: re-runs Gemma on every stored capture (text only, frames are never stored) and
 * writes one JSON line per capture to files/eval.jsonl. The receiver requires the DUMP permission,
 * so only adb (the shell user) can trigger it:
 *
 *   adb shell am broadcast -n com.resumepoc.app/expo.modules.accessibilityreader.EvalReceiver
 *
 * If files/eval_prompt.txt exists it is used as the prompt, with {APP} and {TEXT} replaced, so
 * prompt changes can be compared without a rebuild.
 */
class EvalReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val ctx = context.applicationContext
    val pending = goAsync()
    val out = File(ctx.filesDir, "eval.jsonl")
    val done = File(ctx.filesDir, "eval.done")
    out.delete()
    done.delete()
    val template = File(ctx.filesDir, "eval_prompt.txt").takeIf { it.exists() }?.readText()
    // --es mode flags: the fast two-flag prompt (text only, stored captures keep no frames).
    // --ei limit N: only the N longest-watched videos, so a run stays short.
    val mode = intent.getStringExtra("mode")
    val flagsMode = mode == "flags"
    val limit = intent.getIntExtra("limit", 0)
    // files/flags_prompt.txt (with {TEXT}) replaces the two-flag prompt, to compare prompts.
    val flagsTemplate = File(ctx.filesDir, "flags_prompt.txt").takeIf { it.exists() }?.readText()
    pending.finish()

    // --es mode cases: files/eval_cases.jsonl, one {"id","text","brainrot","ai"} per line, so
    // prompts can be scored on labelled examples (including ones the user has not watched).
    // --es model gemma|smolvlm (default gemma): which model scores the cases. Each case goes through
    // the model's submitFlags, the same call live capture uses, so the timings are the app's own.
    // Debug, adb only (the receiver needs DUMP):
    //   --es mode box                      opens the brainrot box now, over whatever is on screen
    //   --es mode brainrot_limit --ef min 1  sets the session brainrot limit (the app resets it
    //                                        from .env the next time it is opened)
    if (mode == "box") {
      val svc = AccessibilityReaderService.running?.get()
      val limit = ServicePrefs.nudgeConfig(ctx).thresholds["brainrot"]?.toInt() ?: 10
      val ok = svc != null && BrainrotBox.show(svc, limit, limit, force = true)
      Diagnostics.log("debug box: ${if (ok) "shown" else "service not running"}")
      return
    }
    if (mode == "brainrot_limit") {
      val min = intent.getFloatExtra("min", 10f)
      ServicePrefs.prefs(ctx).edit().putFloat("nudge_min_brainrot", min).commit()
      WellbeingWatch.reset()
      Diagnostics.log("debug brainrot limit set to $min min, session reset")
      return
    }

    if (mode == "cases") {
      val modelId = intent.getStringExtra("model") ?: ModelManager.GEMMA
      Thread({ runCases(ctx, modelId, out, done) }, "eval-cases").start()
      return
    }

    GemmaClassifier.runOnModelThread {
      val all = readRows(ctx)
      val rows = if (flagsMode) {
        all.filter { VideoText.isVideo(it.getString("app"), it.list("texts") + it.list("ocr")) && !VideoText.isAd(it.list("texts")) }
          .sortedByDescending { it.optLong("dwell") }
          .let { if (limit > 0) it.take(limit) else it }
      } else all
      Diagnostics.log("eval start rows=${rows.size} mode=${if (flagsMode) "flags" else "full"} customPrompt=${template != null}")
      out.bufferedWriter().use { w ->
        if (flagsMode) {
          for (row in rows) {
            val reel = FinishedReel(
              reelId = row.getString("reelId"), app = row.getString("app"),
              startTs = row.getLong("startTs"), endTs = row.getLong("startTs"), dwellMs = row.optLong("dwell"),
              texts = row.list("texts"), ocrTexts = row.list("ocr"), frameCount = 0,
              thumbBase64 = null, scrollVelocity = "unknown", frames = emptyList()
            )
            val prompt = GemmaClassifier.flagsPrompt(reel, flagsTemplate)
            val (flags, raw, ms) = GemmaClassifier.flagsNow(ctx, reel, 0, prompt)
            val sig = TriageSignals.flags(reel.texts, reel.ocrTexts, reel.dwellMs, 0, 0)
            w.write(
              JSONObject()
                .put("id", row.getLong("id"))
                .put("ms", ms)
                .put("prompt_chars", prompt.length)
                .put("brainrot", flags?.first)
                .put("ai", flags?.second)
                .put("signal_ai", sig.ai)
                .put("signal_brainrot", sig.brainrot)
                .put("raw", (raw ?: "").take(200))
                .toString()
            )
            w.newLine()
            w.flush()
          }
          done.writeText("ok")
          Diagnostics.log("eval done")
          GemmaClassifier.scheduleUnloadPublic()
          return@runOnModelThread
        }
        for (row in rows) {
          val reel = FinishedReel(
            reelId = row.getString("reelId"), app = row.getString("app"),
            startTs = row.getLong("startTs"), endTs = row.getLong("startTs"), dwellMs = 0,
            texts = row.list("texts"), ocrTexts = row.list("ocr"), frameCount = 0,
            thumbBase64 = null, scrollVelocity = "unknown", frames = emptyList()
          )
          val isVideo = VideoText.isVideo(reel.app, reel.texts + reel.ocrTexts)
          val isAd = VideoText.isAd(reel.texts)
          val prompt = template
            ?.replace("{APP}", reel.app)
            ?.replace("{TEXT}", VideoText.content(reel.texts, reel.ocrTexts))
            ?: GemmaClassifier.prompt(reel)
          val started = System.currentTimeMillis()
          // Same path as live capture: non-videos are skipped, ads are labelled without the model.
          val (result, raw) = when {
            !isVideo -> null to "skipped: not a video"
            isAd -> RuleClassifier.Result("other", 0.9, "rules", Tones.NEUTRAL) to "ad"
            else -> try {
              GemmaClassifier.classify(ctx, reel, prompt)
            } catch (e: Throwable) {
              null to "error: ${e.message}"
            }
          }
          val rules = RuleClassifier.classify((reel.texts + reel.ocrTexts).joinToString("\n"), reel.startTs)
          w.write(
            JSONObject()
              .put("id", row.getLong("id"))
              .put("is_video", isVideo)
              .put("is_ad", isAd)
              .put("backend", GemmaClassifier.backend)
              .put("ms", System.currentTimeMillis() - started)
              .put("gemma_category", result?.category)
              .put("gemma_tone", result?.tone)
              .put("gemma_confidence", result?.confidence)
              .put("rules_category", rules.category)
              .put("rules_tone", rules.tone)
              .put("raw", raw.take(400))
              .toString()
          )
          w.newLine()
          w.flush()
        }
      }
      done.writeText("ok")
      Diagnostics.log("eval done")
      GemmaClassifier.scheduleUnloadPublic()
    }
  }

  /** Scores files/eval_cases.jsonl with one model, one case at a time, and writes files/eval.jsonl. */
  private fun runCases(ctx: Context, modelId: String, out: File, done: File) {
    val model = Classifiers.model(modelId)
    val cases = File(ctx.filesDir, "eval_cases.jsonl").takeIf { it.exists() }?.readLines()
      ?.filter { it.isNotBlank() }?.map { JSONObject(it) }.orEmpty()
    Diagnostics.log("eval cases=${cases.size} model=$modelId available=${model?.available(ctx)}")
    out.bufferedWriter().use { w ->
      for (case in cases) {
        // "image": a screenshot under files/ (for example eval_images/b1.jpg), passed like a live frame.
        val image = case.optString("image").takeIf { it.isNotBlank() }
          ?.let { File(ctx.filesDir, it) }?.takeIf { it.exists() }
          ?.let { android.graphics.BitmapFactory.decodeFile(it.path) }
        val reel = FinishedReel(
          reelId = case.optString("id"), app = case.optString("app", "youtube"),
          startTs = 0, endTs = 0, dwellMs = 10_000, texts = listOf(case.getString("text")),
          ocrTexts = emptyList(), frameCount = if (image != null) 1 else 0, thumbBase64 = null,
          scrollVelocity = "unknown", frames = listOfNotNull(image)
        )
        val row = JSONObject()
          .put("id", case.optString("id"))
          .put("model", modelId)
          .put("image", image != null)
          .put("want_brainrot", case.opt("brainrot"))
          .put("want_ai", case.opt("ai"))
        if (model == null || !model.available(ctx)) {
          row.put("error", "model $modelId not available (not downloaded, unsupported phone, or low battery)")
        } else {
          val latch = java.util.concurrent.CountDownLatch(1)
          var outcome: FlagsOutcome? = null
          model.submitFlags(ctx, reel, if (image != null) 1 else 0) { outcome = it; latch.countDown() }
          latch.await(20, java.util.concurrent.TimeUnit.MINUTES)
          val o = outcome
          row.put("brainrot", o?.flags?.first).put("ai", o?.flags?.second)
            .put("p_brainrot", o?.pBrainrot).put("p_ai", o?.pAi)
            .put("load_ms", o?.loadMs).put("encode_ms", o?.encodeMs)
            .put("inference_ms", o?.inferenceMs).put("ms", o?.totalMs)
            .put("frames", o?.frames).put("raw", (o?.raw ?: "").take(120))
        }
        image?.recycle()
        w.write(row.toString())
        w.newLine()
        w.flush()
      }
    }
    done.writeText("ok")
    Diagnostics.log("eval done model=$modelId")
    model?.unload()
  }

  private fun JSONObject.list(key: String): List<String> {
    val a = optJSONArray(key) ?: return emptyList()
    return List(a.length()) { a.optString(it) }
  }

  private fun readRows(ctx: Context): List<JSONObject> {
    val out = ArrayList<JSONObject>()
    NativeStore.get(ctx).readableDatabase.rawQuery(
      "SELECT id, reel_id, app, start_ts, texts, ocr_texts, dwell_ms FROM content_items ORDER BY start_ts",
      null
    ).use { c ->
      while (c.moveToNext()) {
        out.add(
          JSONObject()
            .put("id", c.getLong(0))
            .put("reelId", c.getString(1))
            .put("app", c.getString(2))
            .put("startTs", c.getLong(3))
            .put("texts", JSONArray(c.getString(4)))
            .put("ocr", JSONArray(c.getString(5)))
            .put("dwell", c.getLong(6))
        )
      }
    }
    return out
  }
}
