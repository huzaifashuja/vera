package expo.modules.accessibilityreader

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONObject
import java.io.File

/**
 * Developer tool for the on-device model and test data. The receiver requires the DUMP permission,
 * so only adb (the shell user) can trigger it:
 *
 *   adb shell am broadcast -n com.resumepoc.app/expo.modules.accessibilityreader.EvalReceiver --es mode cases
 *
 * Results go to files/eval.jsonl, and files/eval.done appears when a run is finished.
 */
class EvalReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val ctx = context.applicationContext
    val pending = goAsync()
    val out = File(ctx.filesDir, "eval.jsonl")
    val done = File(ctx.filesDir, "eval.done")
    val mode = intent.getStringExtra("mode")
    pending.finish()

    // --es mode cases: files/eval_cases.jsonl, one {"id","text","brainrot","ai"} per line, so
    // prompts can be scored on labelled examples (including ones the user has not watched).
    // --es model nano (the default and only model) scores the cases. Each case goes through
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
    //   --es mode lying --es window night|winddown|day
    //                                      night or winddown: opens the lying-down box now, over
    //                                      whatever is on screen; day: posts the sit-up note.
    //                                      Layout check only: no guards, nothing logged as sent.
    if (mode == "lying") {
      val window = when (intent.getStringExtra("window")) {
        "winddown" -> LyingWindows.WINDDOWN
        "day" -> LyingWindows.DAY
        else -> LyingWindows.NIGHT
      }
      val limit = (ServicePrefs.nudgeConfig(ctx).thresholds[window] ?: LyingWindows.DEFAULT_MIN[window] ?: 10.0).toInt()
      if (window == LyingWindows.DAY) {
        WellbeingWatch.debugLyingDay(ctx, limit)
        Diagnostics.log("debug lying: day note posted")
        return
      }
      val svc = AccessibilityReaderService.running?.get()
      val ok = svc != null && LyingBox.show(svc, window, limit, limit, force = true)
      Diagnostics.log("debug lying $window box: ${if (ok) "shown" else "service not running"}")
      return
    }
    //   --es mode sort --es kind checkpoint|session|brainrot|night|winddown
    //                                      opens the sorting screen now (layout check, no guards)
    if (mode == "sort") {
      val kind = intent.getStringExtra("kind") ?: "checkpoint"
      // --ez demo true: the progress plays a made-up run of 12 videos (layout check only).
      if (intent.getBooleanExtra("demo", false)) SortProgress.demoNext = 12
      val ok = when (kind) {
        "brainrot" -> SortActivity.open(ctx, SortActivity.MODE_BRAINROT, 10, 10)
        "night" -> SortActivity.open(ctx, SortActivity.MODE_LYING, 20, 20, LyingWindows.NIGHT)
        "winddown" -> SortActivity.open(ctx, SortActivity.MODE_LYING, 15, 15, LyingWindows.WINDDOWN)
        "session" -> SortActivity.open(ctx, SortActivity.MODE_SESSION)
        else -> SortActivity.open(ctx, SortActivity.MODE_CHECKPOINT, count = 20)
      }
      Diagnostics.log("debug sort $kind: ${if (ok) "opened" else "failed"}")
      return
    }
    //   --es mode sort_notice              posts the after-session notification (layout check)
    if (mode == "sort_notice") {
      SortNotice.debugNotify(ctx, 12)
      Diagnostics.log("debug sort notice posted")
      return
    }
    if (mode == "brainrot_limit") {
      val min = intent.getFloatExtra("min", 10f)
      ServicePrefs.prefs(ctx).edit().putFloat("nudge_min_brainrot", min).commit()
      WellbeingWatch.reset()
      Diagnostics.log("debug brainrot limit set to $min min, session reset")
      return
    }
    //   --es mode seed --ei days 6         adds made-up videos to the past N days (none today), so
    //                                      Insights, limits and the first plan can be tried on an
    //                                      emulator. Debug only: this receiver needs the DUMP
    //                                      permission, which only adb has. Remove with Delete all.
    if (mode == "seed") {
      val days = intent.getIntExtra("days", 6).coerceIn(1, 14)
      Thread({ seed(ctx, days) }, "eval-seed").start()
      return
    }

    if (mode == "cases") {
      val modelId = intent.getStringExtra("model") ?: NanoModel.PACK
      out.delete()
      done.delete()
      Thread({ runCases(ctx, modelId, out, done) }, "eval-cases").start()
      return
    }
    Diagnostics.log("eval: unknown mode ${mode ?: "(none)"}; use cases, box, lying, brainrot_limit or seed")
  }

  /**
   * Made-up videos for the past [days] days: a steady daily mix (60 to 105 videos, about a third
   * brainrot, some AI-made, a late-night run with the phone in bed every other day). Fixed seed,
   * so every run adds the same days. Text is a placeholder; nothing real is stored.
   */
  private fun seed(ctx: Context, days: Int) {
    val store = NativeStore.get(ctx)
    val rnd = java.util.Random(42)
    val apps = listOf("com.instagram.android", "com.google.android.youtube", "com.zhiliaoapp.musically")
    var total = 0
    for (d in days downTo 1) {
      val cal = java.util.Calendar.getInstance().apply {
        add(java.util.Calendar.DAY_OF_YEAR, -d)
        set(java.util.Calendar.HOUR_OF_DAY, 12)
        set(java.util.Calendar.MINUTE, 0)
      }
      val count = 60 + rnd.nextInt(46)
      val late = d % 2 == 0
      // App time for the day, the way UsageStats would report it (the past-day cache is read first).
      val times = HashMap<String, UsageStatsCollector.AppTime>()
      for (i in 0 until count) {
        // Spread over the afternoon and evening; on late days the last 15 run past 23:00 in bed.
        val lateOne = late && i >= count - 15
        val hour = if (lateOne) 23 else 13 + (i * 9 / count)
        val startCal = (cal.clone() as java.util.Calendar).apply {
          set(java.util.Calendar.HOUR_OF_DAY, hour)
          set(java.util.Calendar.MINUTE, (i * 7) % 60)
          set(java.util.Calendar.SECOND, rnd.nextInt(60))
        }
        val dwell = 6_000L + rnd.nextInt(22_000)
        val start = startCal.timeInMillis
        val rot = rnd.nextDouble() < 0.33
        val ai = rnd.nextDouble() < 0.08
        val reel = FinishedReel(
          reelId = "seed-$d-$i", app = apps[i % apps.size], startTs = start, endTs = start + dwell,
          dwellMs = dwell, texts = listOf("seed video $i"), ocrTexts = emptyList(), frameCount = 0,
          thumbBase64 = null, scrollVelocity = "normal", frames = emptyList(),
        )
        val cls = RuleClassifier.Result(
          category = "passive_entertainment", confidence = 0.8, model = "seed",
          tone = if (rot) "brainrot" else Tones.NEUTRAL, ai = ai,
        )
        store.insert(reel, cls, countable = true, inBed = lateOne)
        // Screen time is keyed by app name (instagram, youtube, tiktok), not by package.
        times.getOrPut(ServicePrefs.APP_BY_PACKAGE[reel.app] ?: reel.app) { UsageStatsCollector.AppTime() }.apply {
          // Feeds also show posts and comments, so app time runs about a third above video time.
          minutes += dwell * 1.35 / 60_000.0
          if (i % 12 == 0) opens++
          if (lateOne) lateNightMinutes += dwell * 1.35 / 60_000.0
        }
        total++
      }
      store.cacheScreenTime(DayKeys.of(cal.timeInMillis), times)
    }
    Diagnostics.log("debug seed: $total videos over $days days")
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
}
