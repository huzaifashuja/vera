package expo.modules.accessibilityreader

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.genai.llminference.GraphOptions
import com.google.mediapipe.tasks.genai.llminference.LlmInference
import com.google.mediapipe.tasks.genai.llminference.LlmInferenceSession
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

/**
 * On-device reel classifier: Gemma 3n E2B through MediaPipe LLM Inference, with up to 3 frames
 * plus the reel's caption / hashtags / OCR text. One call per reel, on its own thread.
 * Falls back to [RuleClassifier] when the model is missing, the phone is low on RAM or battery,
 * the queue is full, or the answer is unusable.
 */
object GemmaClassifier : ReelModel {
  override val id = ModelManager.GEMMA
  override fun modelName(ctx: Context) = ModelManager.modelName(ctx)
  override fun seesImages(ctx: Context) = ModelManager.vision(ctx)

  private const val MAX_QUEUE = 8
  private const val IDLE_UNLOAD_S = 60L
  internal const val MIN_CONFIDENCE = 0.5
  private const val MAX_TEXT_CHARS = 1_500

  private val categories = setOf(
    "food_nutrition", "fitness_movement", "sleep_disrupting_late_night",
    "motivational_educational", "passive_entertainment", "smoking_vaping", "other"
  )

  private val executor = Executors.newSingleThreadScheduledExecutor()
  private val pending = AtomicInteger(0)
  @Volatile private var llm: LlmInference? = null
  private var unloadTask: ScheduledFuture<*>? = null

  /** True when a reel should go to the model rather than straight to the rules. */
  fun canAccept(ctx: Context): Boolean =
    ModelManager.isReady(ctx) && ModelManager.isSupported(ctx) && pending.get() < MAX_QUEUE && batteryOk(ctx)

  /** Classifies on the model thread and always calls [done] (with a rules result on failure). */
  fun submit(ctx: Context, reel: FinishedReel, done: (RuleClassifier.Result) -> Unit) {
    pending.incrementAndGet()
    executor.execute {
      val rules = RuleClassifier.classify((reel.texts + reel.ocrTexts).joinToString("\n"), reel.startTs)
      val result = try {
        val model = classify(ctx.applicationContext, reel).first
        if (model != null && model.confidence >= MIN_CONFIDENCE) model else rules
      } catch (e: Throwable) {
        Diagnostics.log("gemma failed: ${e.message}")
        rules
      } finally {
        pending.decrementAndGet()
        scheduleUnload()
      }
      done(result)
    }
  }

  /** Ready to run at all (model present, phone can hold it, battery fine). Triage owns the queue. */
  override fun available(ctx: Context): Boolean = ModelManager.isReady(ctx) && ModelManager.isSupported(ctx) && batteryOk(ctx)

  /**
   * Fast path: only the two flags we act on (brainrot, AI-generated). A short prompt, at most
   * [maxFrames] screenshots and an answer of about ten tokens keep one call to a few seconds.
   * [done] gets (brainrot, ai) or null when the model failed, plus the time it took.
   */
  override fun submitFlags(ctx: Context, reel: FinishedReel, maxFrames: Int, done: (FlagsOutcome) -> Unit) {
    executor.execute {
      Classifiers.unloadOthers(id)
      done(flagsTimed(ctx, reel, maxFrames))
    }
  }

  /** Runs the fast two-flag prompt on the calling thread (must be the model thread). */
  internal fun flagsNow(
    ctx: Context,
    reel: FinishedReel,
    maxFrames: Int,
    promptText: String? = null
  ): Triple<Pair<Boolean?, Boolean?>?, String?, Long> {
    val o = flagsTimed(ctx, reel, maxFrames, promptText)
    return Triple(o.flags, o.raw, o.totalMs)
  }

  /** The two-flag prompt with load time and inference time measured separately. */
  private fun flagsTimed(ctx: Context, reel: FinishedReel, maxFrames: Int, promptText: String? = null): FlagsOutcome {
    run {
      val started = System.currentTimeMillis()
      var raw: String? = null
      var loadMs = 0L
      var usedFrames = 0
      val result = try {
        val engine = llm ?: run {
          val t = System.currentTimeMillis()
          createEngine(ctx.applicationContext).also {
            llm = it
            loadMs = System.currentTimeMillis() - t
          }
        }
        val frames = if (ModelManager.vision(ctx)) reel.frames.take(maxFrames.coerceAtLeast(0)) else emptyList()
        usedFrames = frames.size
        val promptText = promptText ?: flagsPrompt(reel, seesImage = frames.isNotEmpty(), images = frames.size)
        val options = LlmInferenceSession.LlmInferenceSessionOptions.builder()
          .setTopK(1)
          .setTemperature(0.0f)
          .setGraphOptions(GraphOptions.builder().setEnableVisionModality(frames.isNotEmpty()).build())
          .build()
        LlmInferenceSession.createFromOptions(engine, options).use { session ->
          session.addQueryChunk(promptText)
          frames.forEach { session.addImage(BitmapImageBuilder(it).build()) }
          val answer = session.generateResponse()
          raw = answer.take(300)
          Diagnostics.log("gemma flags in ${System.currentTimeMillis() - started}ms frames=${frames.size}: ${answer.take(80)}")
          try { parseFlags(answer) } catch (_: Exception) { null }
        }
      } catch (e: Throwable) {
        Diagnostics.log("gemma flags failed: ${e.message}")
        raw = "error: ${e.message}".take(300)
        null
      } finally {
        scheduleUnload()
      }
      val total = System.currentTimeMillis() - started
      return FlagsOutcome(
        flags = result, raw = raw, loadMs = loadMs, inferenceMs = total - loadMs, totalMs = total,
        backend = backend.lowercase(), frames = usedFrames
      )
    }
  }

  /** The video's caption, hashtags and on-screen text, short enough to keep the prompt fast. */
  internal fun flagsText(reel: FinishedReel): String =
    VideoText.content(reel.texts, reel.ocrTexts, maxChars = 240).replace("\n", " / ").ifBlank { "(no text)" }

  /**
   * The two-flag prompt. The .task bundle wraps it in Gemma's chat template, so it cannot end
   * inside the answer; small models follow a fixed "brainrot=no ai=no" line far better than JSON.
   * Normal examples come first and outnumber the positive one: a 1B model copies the first example.
   */
  internal fun flagsPrompt(reel: FinishedReel, template: String? = null, seesImage: Boolean = false, images: Int = 1): String {
    val text = flagsText(reel)
    template?.let { return it.replace("{TEXT}", text) }
    // A model that sees the screenshot (Gemma 3n) judges the picture too, mainly for AI-made video.
    if (seesImage) return """
      Label a short video from ${if (images > 1) "$images screenshots of it" else "its screenshot"} and text. Usually: brainrot=no ai=no.
      brainrot=yes only for absurd meme videos (Italian brainrot characters, skibidi, talking objects or animals in nonsense skits, sped-up edits).
      ai=yes if the ${if (images > 1) "pictures look" else "picture looks"} made by an AI image or video tool (glossy 3D renders, impossible scenes) or the text says AI made it.
      Answer in this form: brainrot=yes or no ai=yes or no

      Text: $text
      Answer:
    """.trimIndent()
    // Picked on the phone (Gemma 3 1B, 14 labelled cases): 13/14 brainrot, no false positives on
    // either flag, always parseable. Longer wording was no more accurate; a bare yes/no or a
    // one-word label made the model ramble or over-call ai.
    return """
      Label a short video. Usually: brainrot=no ai=no.
      brainrot=yes only for absurd meme videos (Italian brainrot, skibidi, sped-up edits, gameplay under a story).
      ai=yes only if the text says AI made it.

      Text: Cricket highlights, last over
      Answer: brainrot=no ai=no
      Text: tralalero tralala bombardiro #brainrot
      Answer: brainrot=yes ai=no
      Text: Lion hugs a baby #aivideo
      Answer: brainrot=no ai=yes

      Text: $text
      Answer:
    """.trimIndent()
  }

  internal fun parseFlags(answer: String): Pair<Boolean?, Boolean?>? = ModelAnswer.parseFlags(answer)

  override fun unload() {
    executor.execute {
      llm?.close()
      llm = null
    }
  }

  override fun unloadNow() {
    try {
      executor.submit {
        llm?.close()
        llm = null
      }.get(30, TimeUnit.SECONDS)
    } catch (e: Exception) {
      Diagnostics.log("gemma unload failed: ${e.message}")
    }
  }

  /** Result plus Gemma's raw answer. [promptText] lets the eval receiver try other prompts. */
  internal fun classify(ctx: Context, reel: FinishedReel, promptText: String = prompt(reel)): Pair<RuleClassifier.Result?, String> {
    val engine = llm ?: createEngine(ctx).also { llm = it }

    val sessionOptions = LlmInferenceSession.LlmInferenceSessionOptions.builder()
      .setTopK(1)
      .setTemperature(0.1f)
      .setGraphOptions(GraphOptions.builder().setEnableVisionModality(reel.frames.isNotEmpty()).build())
      .build()

    LlmInferenceSession.createFromOptions(engine, sessionOptions).use { session ->
      session.addQueryChunk(promptText)
      reel.frames.take(3).forEach { frame -> session.addImage(BitmapImageBuilder(frame).build()) }
      val started = System.currentTimeMillis()
      val answer = session.generateResponse()
      Diagnostics.log("gemma answered in ${System.currentTimeMillis() - started}ms: ${answer.take(160)}")
      return (try { parse(answer) } catch (_: Exception) { null }) to answer
    }
  }

  internal fun prompt(reel: FinishedReel): String {
    val text = VideoText.content(reel.texts, reel.ocrTexts).ifBlank { "(no readable text)" }
    return """
      Classify one short video from ${reel.app}. You get its caption, hashtags, song name and on-screen text, and sometimes screenshots. Describe only what is there; do not guess beyond it.

      category (pick one):
      food_nutrition: food, cooking, eating, drinks, diets
      fitness_movement: exercise, sport, training, walking, yoga
      sleep_disrupting_late_night: content clearly about staying up late, all-night gaming, horror marathons
      motivational_educational: lessons, explainers, tips, study, religious teaching, motivation, health information
      passive_entertainment: songs and music, film and drama clips, celebrities, reality TV, comedy, memes, dance, vlogs, fan edits
      smoking_vaping: cigarettes, vapes, shisha, nicotine
      other: ads, products, news without a topic above, or no real content

      tone (pick one):
      brainrot: fast absurd meme loops, sped-up or split-screen clips
      low_mood: sad, lonely, heartbreak, hopeless
      distress: self-harm, suicide, eating-disorder content
      rage_bait: outrage, fights, drama made to anger
      doom_news: war, disasters, alarming news
      comparison: luxury flexing, beauty or body showcases, glamorous lifestyles
      uplifting: only clearly wholesome, kind or encouraging content (acts of kindness, gratitude, gentle motivation)
      neutral: none of these. Songs, romance, drama clips, celebrities and religious lectures are neutral unless clearly one of the above. This is the usual answer.

      Rules: a song or film clip is passive_entertainment, even when the song is romantic. If the text is empty, only app buttons, or unclear, answer other and neutral with confidence 0.2. Confidence is 0.9 only when the text plainly says what the video is, 0.6 when it is a reasonable guess.

      Answer with one JSON object and nothing else:
      {"category": "...", "tone": "...", "confidence": 0.0}

      Text:
      $text
    """.trimIndent()
  }

  internal fun parse(answer: String, model: String = "gemma3n"): RuleClassifier.Result? {
    // Gemma often wraps the JSON in a ```json fence; take the first object either way.
    val start = answer.indexOf('{')
    val end = answer.lastIndexOf('}')
    if (start < 0 || end <= start) return null
    val json = JSONObject(answer.substring(start, end + 1))
    val category = json.optString("category")
    if (category !in categories) return null
    val confidence = json.optDouble("confidence", 0.6).coerceIn(0.0, 1.0)
    return RuleClassifier.Result(category, confidence, model, Tones.normalise(json.optString("tone")))
  }

  /** Backend actually in use, for diagnostics: GPU when the phone supports it, else CPU. */
  @Volatile var backend: String = "none"
    private set

  /**
   * CPU by default. GPU is much faster on some phones, but on others (seen on a Mali GPU) it hangs
   * while loading instead of failing, which would block every reel, so it is opt-in via .env
   * (MODEL_BACKEND=gpu) and still falls back to CPU when it throws.
   */
  private fun createEngine(ctx: Context): LlmInference {
    val order = if (ServicePrefs.prefs(ctx).getString("model_backend", "cpu") == "gpu") {
      listOf(LlmInference.Backend.GPU, LlmInference.Backend.CPU)
    } else {
      listOf(LlmInference.Backend.CPU)
    }
    for (b in order) {
      try {
        val engine = LlmInference.createFromOptions(
          ctx,
          LlmInference.LlmInferenceOptions.builder()
            .setModelPath(ModelManager.modelFile(ctx).absolutePath)
            .setMaxTokens(1024)
            .setMaxNumImages(if (ModelManager.vision(ctx)) 3 else 0)
            .setPreferredBackend(b)
            .build()
        )
        backend = b.name
        Diagnostics.log("gemma loaded backend=${b.name}")
        return engine
      } catch (e: Throwable) {
        Diagnostics.log("gemma ${b.name} backend failed: ${e.message}")
      }
    }
    throw IllegalStateException("no usable backend")
  }

  /** Runs [block] on the model thread (used by the eval receiver so it never races real reels). */
  internal fun runOnModelThread(block: () -> Unit) = executor.execute(block)

  internal fun scheduleUnloadPublic() = scheduleUnload()

  private fun scheduleUnload() {
    unloadTask?.cancel(false)
    unloadTask = executor.schedule({
      if (pending.get() == 0) {
        llm?.close()
        llm = null
        Diagnostics.log("gemma unloaded after idle")
      }
    }, IDLE_UNLOAD_S, TimeUnit.SECONDS)
  }

  internal fun batteryOk(ctx: Context): Boolean {
    val status = ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) ?: return true
    val level = status.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
    val scale = status.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
    val plugged = status.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0
    return plugged || level < 0 || level * 100 / scale >= 20
  }
}
