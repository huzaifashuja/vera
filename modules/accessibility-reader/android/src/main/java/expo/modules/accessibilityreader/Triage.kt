package expo.modules.accessibilityreader

import android.content.Context
import java.util.Collections

/**
 * Decides, per finished video, whether the slow on-device model is worth asking at all.
 *
 *   glance   watched less than WATCH_MIN: swiped past, not watched. Counted, never sent.
 *   cache    the same caption was labelled before: reuse it.
 *   signals  the app's AI label, an AI tool watermark, explicit brainrot tags or very fast cuts.
 *   model    still unknown and watched at least MODEL_MIN: queued for SmolVLM2 (brainrot and AI-made).
 *
 * The model queue is tiny (MODEL_QUEUE_MAX) and keeps the longest-watched videos: when it is full
 * the shortest one is dropped and simply keeps its instant label. Nothing ever waits on the model.
 */
object Triage {
  data class Config(val watchMinMs: Long, val modelMinMs: Long, val queueMax: Int, val frames: Int)

  fun config(ctx: Context): Config {
    val p = ServicePrefs.prefs(ctx)
    return Config(
      watchMinMs = p.getLong("watch_min_ms", 1_000L),
      modelMinMs = p.getLong("model_min_ms", 1_000L),
      queueMax = p.getInt("model_queue_max", 20).coerceIn(0, 30),
      // Every video the model sees gets at least one screenshot and at most three.
      frames = p.getInt("model_frames", 3).coerceIn(1, 3)
    )
  }

  /** Instant decision. [cacheKey] is set when the labels should be cached once known. */
  data class Decision(val result: RuleClassifier.Result, val askModel: Boolean, val cacheKey: String?)

  fun decide(ctx: Context, reel: FinishedReel, rules: RuleClassifier.Result): Decision {
    val cfg = config(ctx)
    val sig = TriageSignals.flags(reel.texts, reel.ocrTexts, reel.dwellMs, reel.framesSeen, reel.cuts)
    val key = Classifiers.scopedKey(ctx, TriageSignals.contentKey(reel.app, VideoText.content(reel.texts, reel.ocrTexts)))

    fun withFlags(brainrot: Boolean?, ai: Boolean?, gate: String): RuleClassifier.Result {
      val tone = when {
        rules.tone == "distress" -> "distress"
        brainrot == true -> "brainrot"
        brainrot == false && rules.tone == "brainrot" -> Tones.NEUTRAL
        else -> rules.tone
      }
      return rules.copy(tone = tone, ai = ai, triage = gate, signals = sig.reason.ifBlank { null })
    }

    // 1. Glance: a swipe-past is counted but not worth any more work.
    if (reel.dwellMs < cfg.watchMinMs) {
      Stats.glances++
      return Decision(withFlags(sig.brainrot, sig.ai, "glance"), askModel = false, cacheKey = null)
    }
    // 2. Seen before.
    if (key != null) {
      NativeStore.get(ctx).cachedLabel(key)?.let { (b, a) ->
        Stats.cacheHits++
        return Decision(withFlags(b ?: sig.brainrot, a ?: sig.ai, "cache"), askModel = false, cacheKey = null)
      }
    }
    // 3. Clear signals decide on their own. An explicit AI label or brainrot tag is enough.
    if (sig.ai == true || sig.brainrot == true) {
      Stats.signalDecisions++
      Diagnostics.log("triage signals ${sig.reason}")
      return Decision(
        withFlags(sig.brainrot ?: false, sig.ai ?: false, "signals"),
        askModel = false,
        cacheKey = key
      )
    }
    // 4. Unknown: ask the model only if it was really watched and there is something to read.
    val hasContent = VideoText.content(reel.texts, reel.ocrTexts).length >= 12 || reel.frames.isNotEmpty()
    val ask = reel.dwellMs >= cfg.modelMinMs && hasContent && cfg.queueMax > 0
    return Decision(withFlags(null, null, if (ask) "queued" else "rules"), askModel = ask, cacheKey = key)
  }

  // ---- model queue -----------------------------------------------------------------------------

  private class Job(
    val reel: FinishedReel,
    val id: Long,
    val stored: RuleClassifier.Result,
    val cacheKey: String?,
    val model: ReelModel,
    val enqueuedAt: Long,
    val onStart: () -> Unit,
    val onDone: (RuleClassifier.Result?) -> Unit
  )

  private val queue = Collections.synchronizedList(ArrayList<Job>())
  @Volatile private var runningId: Long? = null

  /** Rows waiting in the queue or being labelled right now. */
  fun inFlightIds(): Set<Long> = synchronized(queue) { queue.map { it.id }.toSet() + listOfNotNull(runningId) }

  @Volatile private var running = false

  /**
   * Queues a video for the model. [onStart] runs when the model starts on it; [onDone] gets the
   * refined result, or null when it was dropped from a full queue or no model is available.
   */
  fun enqueue(
    ctx: Context,
    reel: FinishedReel,
    id: Long,
    stored: RuleClassifier.Result,
    cacheKey: String?,
    onStart: () -> Unit = {},
    onDone: (RuleClassifier.Result?) -> Unit
  ) {
    val cfg = config(ctx)
    val model = Classifiers.active(ctx)
    if (model == null || !model.available(ctx)) {
      onDone(null)
      return
    }
    val dropped: Job?
    synchronized(queue) {
      queue.add(Job(reel, id, stored, cacheKey, model, System.currentTimeMillis(), onStart, onDone))
      // Keep the longest-watched videos; drop the shortest when over the limit.
      dropped = if (queue.size > cfg.queueMax) queue.minByOrNull { it.reel.dwellMs }?.also { queue.remove(it) } else null
    }
    if (dropped != null) {
      Stats.dropped++
      logDropped(ctx, dropped)
      dropped.onDone(null)
    }
    pump(ctx)
  }

  /** The user picked another classifier: waiting videos keep their instant label. */
  fun dropQueued(ctx: Context) {
    val waiting = synchronized(queue) { ArrayList(queue).also { queue.clear() } }
    waiting.forEach {
      logDropped(ctx, it)
      it.onDone(null)
    }
  }

  private fun logDropped(ctx: Context, job: Job) {
    EvalLog.record(
      ctx,
      EvalLog.Row(job.id, job.reel, job.model.id, job.model.modelName(ctx), "dropped", job.stored.tone == "brainrot", job.stored.ai)
    )
  }

  private fun pump(ctx: Context) {
    val job: Job
    synchronized(queue) {
      if (running || queue.isEmpty()) return
      job = queue.maxByOrNull { it.reel.dwellMs }!!
      queue.remove(job)
      running = true
      runningId = job.id
    }
    try {
      job.onStart()
    } catch (_: Exception) {
    }
    val cfg = config(ctx)
    val startedAt = System.currentTimeMillis()
    job.model.submitFlags(ctx, job.reel, cfg.frames) { outcome ->
      val flags = outcome.flags
      val raw = outcome.raw
      val ms = outcome.totalMs
      Stats.modelCalls++
      Stats.modelMs += ms
      val result = flags?.let { (b, modelAi) ->
        val sawImage = job.model.seesImages(ctx) && outcome.frames > 0
        val a = ModelAnswer.checkedAi(modelAi, sawImage, (job.reel.texts + job.reel.ocrTexts).joinToString(" "))
        val tone = when {
          job.stored.tone == "distress" -> "distress"
          b == true -> "brainrot"
          b == false && job.stored.tone == "brainrot" -> Tones.NEUTRAL
          else -> job.stored.tone
        }
        job.stored.copy(tone = tone, ai = a, model = job.model.modelName(ctx), triage = "model", modelRaw = raw, modelMs = ms)
      } ?: job.stored.copy(triage = "model_failed", modelRaw = raw, modelMs = ms)
      if (flags != null && job.cacheKey != null) {
        try {
          NativeStore.get(ctx).cacheLabel(job.cacheKey, flags.first, result.ai, "model")
        } catch (_: Exception) {
        }
      }
      EvalLog.record(
        ctx,
        EvalLog.Row(
          job.id, job.reel, job.model.id, job.model.modelName(ctx), result.triage,
          brainrot = result.tone == "brainrot", ai = result.ai,
          outcome = outcome, queuedMs = startedAt - job.enqueuedAt
        )
      )
      job.onDone(result)
      val drained = synchronized(queue) {
        running = false
        runningId = null
        queue.isEmpty()
      }
      // Free the model (SmolVLM2 holds about 1.8 GB) as soon as nothing waits for it. While the
      // user scrolls, reels arrive faster than the model labels them, so the queue rarely empties
      // and there are no extra reloads; once it does, Android has the memory back at once instead
      // of after the 60 s idle timer, which makes it far less likely to kill the service.
      if (drained) {
        Diagnostics.log("model queue empty: unloading ${job.model.id}")
        job.model.unload()
      }
      pump(ctx)
    }
  }

  /** Counters for diagnostics: how often each gate saved a model call. */
  object Stats {
    @Volatile var glances = 0
    @Volatile var cacheHits = 0
    @Volatile var signalDecisions = 0
    @Volatile var modelCalls = 0
    @Volatile var dropped = 0
    @Volatile var modelMs = 0L

    fun snapshot(): Map<String, Any> = mapOf(
      "glances" to glances,
      "cacheHits" to cacheHits,
      "signalDecisions" to signalDecisions,
      "modelCalls" to modelCalls,
      "modelDropped" to dropped,
      "modelAvgMs" to (if (modelCalls > 0) (modelMs / modelCalls).toDouble() else 0.0),
      "queued" to queue.size
    )
  }
}
