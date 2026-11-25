package expo.modules.accessibilityreader

import android.content.Context
import java.util.Collections

/**
 * Decides, per finished video, whether the slow on-device model is worth asking at all.
 *
 *   glance   watched less than WATCH_MIN: swiped past, not watched. Counted, never sent.
 *   cache    the same caption was labelled before: reuse it.
 *   signals  the app's AI label, an AI tool watermark, explicit brainrot tags or very fast cuts.
 *   model    still unknown and watched at least MODEL_MIN: queued for Gemini Nano (brainrot, AI-made,
 *            and the content signals: mood, informational, ad, clickbait, shopping).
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
      // Every video the model sees gets at least one screenshot and at most four (one 2x2 grid).
      frames = p.getInt("model_frames", 4).coerceIn(1, 4)
    )
  }

  /** Instant decision. [cacheKey] is set when the labels should be cached once known. */
  data class Decision(val result: RuleClassifier.Result, val askModel: Boolean, val cacheKey: String?)

  fun decide(ctx: Context, reel: FinishedReel, ruleResult: RuleClassifier.Result): Decision {
    val cfg = config(ctx)
    // Every video gets the instant content guess (mood, informational, ad, clickbait, shopping).
    val rules = ruleResult.copy(content = ruleResult.content.merge(ContentSignals.fromText(reel.texts, reel.ocrTexts)))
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
        val cached = withFlags(b ?: sig.brainrot, a ?: sig.ai, "cache")
        val content = NativeStore.get(ctx).cachedContent(key)
        return Decision(cached.copy(content = cached.content.merge(content)), askModel = false, cacheKey = null)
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
    val onDone: (RuleClassifier.Result?) -> Unit,
    val onDeferred: () -> Unit
  )

  private val queue = Collections.synchronizedList(ArrayList<Job>())
  @Volatile private var runningId: Long? = null

  /** Rows waiting in the queue or being labelled right now. */
  fun inFlightIds(): Set<Long> = synchronized(queue) { queue.map { it.id }.toSet() + listOfNotNull(runningId) }

  @Volatile private var running = false

  /** Set by the service: called when the queue empties, to fetch the next stored batch. */
  @Volatile var onDrained: (() -> Unit)? = null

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
    onDeferred: (() -> Unit)? = null,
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
      queue.add(Job(reel, id, stored, cacheKey, model, System.currentTimeMillis(), onStart, onDone, onDeferred ?: { onDone(null) }))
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
    // A video that waited for Vera to open has its screenshots in FrameStash, not in memory. They
    // are read here, one video at a time (never the whole queue at once), and let go after the call.
    val stashed = if (job.reel.frames.isEmpty() && job.model.seesImages(ctx)) FrameStash.load(ctx, job.id, cfg.frames) else emptyList()
    val reel = if (stashed.isEmpty()) job.reel else job.reel.copy(frames = stashed)
    job.model.submitFlags(ctx, reel, cfg.frames) { outcome ->
      stashed.forEach { it.recycle() }
      if (outcome.deferred) {
        // Gemini Nano cannot run while another app is in front. This video and every one waiting
        // behind it keep their instant label and stay queued in the store; the text-only pass runs
        // when the user opens Vera (AccessibilityReaderService.recoverModelQueue).
        val waiting = synchronized(queue) {
          running = false
          runningId = null
          ArrayList(queue).also { queue.clear() }
        }
        (listOf(job) + waiting).forEach {
          try {
            it.onDeferred()
          } catch (_: Exception) {
          }
        }
        return@submitFlags
      }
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
        job.stored.copy(
          tone = tone, ai = a, model = job.model.modelName(ctx), triage = "model", modelRaw = raw, modelMs = ms,
          content = job.stored.content.merge(outcome.content)
        )
      } ?: job.stored.copy(triage = "model_failed", modelRaw = raw, modelMs = ms, content = job.stored.content.merge(outcome.content))
      if (flags != null && job.cacheKey != null) {
        try {
          NativeStore.get(ctx).cacheLabel(job.cacheKey, flags.first, result.ai, "model", result.content)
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
      SortProgress.onLabelled(result)
      val drained = synchronized(queue) {
        running = false
        runningId = null
        queue.isEmpty()
      }
      // Lets the model free its memory once nothing waits for it (AICore manages Gemini Nano's).
      if (drained) {
        Diagnostics.log("model queue empty: unloading ${job.model.id}")
        job.model.unload()
        // While Vera is on top (the sorting screen or the app), the next batch waiting in the store.
        try {
          onDrained?.invoke()
        } catch (_: Exception) {
        }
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
