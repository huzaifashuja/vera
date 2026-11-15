package expo.modules.accessibilityreader

import android.content.Context
import android.graphics.Bitmap
import android.os.Process
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import kotlin.math.max
import kotlin.math.roundToInt

/** The llama.cpp bridge (src/main/cpp). */
internal object SmolVlmNative {
  /** False on phones without the arm64 library: the mode is then shown as unsupported. */
  val libraryLoaded: Boolean by lazy {
    try {
      System.loadLibrary("sukoon_llama")
      true
    } catch (e: Throwable) {
      Diagnostics.log("smolvlm library unavailable: ${e.message}")
      false
    }
  }

  external fun nativeLoad(model: String, mmproj: String, threads: Int, nCtx: Int, imageMaxTokens: Int): Long
  external fun nativeScore(handle: Long, rgbs: Array<ByteArray>?, widths: IntArray?, heights: IntArray?, questions: Array<ByteArray>): String
  external fun nativeFree(handle: Long)
}

/** SmolVLM2-2.2B through llama.cpp: up to three screenshots plus the video's text, one call per video. */
object SmolVlmClassifier : ReelModel {
  override val id = ModelManager.SMOLVLM

  private const val IDLE_UNLOAD_S = 60L
  private const val N_CTX = 2048
  private const val LONG_EDGE = 384
  // Keeps the screenshot to one tile. Without it llama.cpp encodes nine and a call takes minutes.
  private const val IMAGE_MAX_TOKENS = 48

  private val executor = Executors.newSingleThreadScheduledExecutor { task ->
    Thread({
      // Lowered a little so scrolling stays smooth. Android's "background" level would starve it.
      Process.setThreadPriority(5)
      task.run()
    }, "smolvlm")
  }
  @Volatile private var handle = 0L
  private var unloadTask: ScheduledFuture<*>? = null

  override fun modelName(ctx: Context) = "smolvlm2"
  override fun seesImages(ctx: Context) = true
  override fun available(ctx: Context): Boolean =
    ModelManager.isReady(ctx, id) && ModelManager.isSupported(ctx, id) && Battery.ok(ctx)

  override fun submitFlags(ctx: Context, reel: FinishedReel, maxFrames: Int, done: (FlagsOutcome) -> Unit) {
    executor.execute {
      Classifiers.unloadOthers(id)
      done(score(ctx.applicationContext, reel, maxFrames))
    }
  }

  private fun score(ctx: Context, reel: FinishedReel, maxFrames: Int): FlagsOutcome {
    val started = System.currentTimeMillis()
    val prefs = ServicePrefs.prefs(ctx)
    val threads = prefs.getInt("smolvlm_threads", 6).coerceIn(1, 12)
    var loadMs = 0L
    var encodeMs: Long? = null
    // Best-first frames from CaptureSession; at most MAX_IMAGES, and at most MODEL_FRAMES.
    val n = SmolScoring.imagesToSend(maxFrames, reel.frames.size)
    val images = reel.frames.take(n).map { rgbOf(it) }
    val backend = "cpu x$threads"
    return try {
      if (handle == 0L) {
        val t = System.currentTimeMillis()
        handle = SmolVlmNative.nativeLoad(
          ModelManager.smolModelFile(ctx).absolutePath,
          ModelManager.smolMmprojFile(ctx).absolutePath,
          threads, N_CTX, IMAGE_MAX_TOKENS
        )
        loadMs = System.currentTimeMillis() - t
        Diagnostics.log("smolvlm loaded in ${loadMs}ms threads=$threads")
      }
      val mode = prefs.getString("smolvlm_questions", "two") ?: "two"
      val questions = SmolScoring.questions(mode)
      val text = flagsText(reel)
      val prompts = questions.map { SmolScoring.prompt(it, text).toByteArray(Charsets.UTF_8) }.toTypedArray()
      val json = JSONObject(
        if (images.isEmpty()) {
          SmolVlmNative.nativeScore(handle, null, null, null, prompts)
        } else {
          SmolVlmNative.nativeScore(
            handle,
            images.map { it.bytes }.toTypedArray(),
            IntArray(images.size) { images[it].width },
            IntArray(images.size) { images[it].height },
            prompts
          )
        }
      )
      encodeMs = json.optLong("encodeMs")
      val answers = json.getJSONArray("answers")
      val probs = LinkedHashMap<String, Double?>()
      questions.forEachIndexed { i, q ->
        val top = answers.getJSONObject(i).getJSONArray("top")
        val tokens = List(top.length()) { n -> top.getJSONArray(n).let { it.getString(0) to it.getDouble(1) } }
        probs[q.feature] = SmolScoring.candidateProb(tokens, q.yes, q.no)
      }
      val d = SmolScoring.decide(
        mode, probs,
        brainrotThreshold = prefs.getFloat("smolvlm_brainrot_threshold", SmolScoring.BRAINROT_THRESHOLD.toFloat()).toDouble(),
        aiThreshold = prefs.getFloat("smolvlm_ai_threshold", SmolScoring.AI_THRESHOLD.toFloat()).toDouble()
      )
      val total = System.currentTimeMillis() - started
      Diagnostics.log("smolvlm flags in ${total}ms frames=${images.size}: ${d.raw}")
      FlagsOutcome(
        flags = if (d.brainrot == null && d.ai == null) null else d.brainrot to d.ai,
        raw = d.raw, pBrainrot = d.pBrainrot, pAi = d.pAi,
        loadMs = loadMs, encodeMs = encodeMs,
        inferenceMs = total - loadMs - (encodeMs ?: 0L), totalMs = total,
        backend = backend, frames = images.size
      )
    } catch (e: Throwable) {
      Diagnostics.log("smolvlm failed: ${e.message}")
      val total = System.currentTimeMillis() - started
      FlagsOutcome(
        flags = null, raw = "error: ${e.message}".take(300), loadMs = loadMs, encodeMs = encodeMs,
        inferenceMs = total - loadMs - (encodeMs ?: 0L), totalMs = total, backend = backend
      )
    } finally {
      scheduleUnload()
    }
  }

  /** The video's caption, hashtags and on-screen text, short enough to keep the prompt fast. */
  internal fun flagsText(reel: FinishedReel): String =
    VideoText.content(reel.texts, reel.ocrTexts, maxChars = 240).replace("\n", " / ").ifBlank { "(no text)" }

  private class Rgb(val bytes: ByteArray, val width: Int, val height: Int)

  private fun rgbOf(frame: Bitmap): Rgb {
    val scale = LONG_EDGE.toDouble() / max(frame.width, frame.height)
    val scaled = if (scale < 1.0) {
      Bitmap.createScaledBitmap(frame, (frame.width * scale).roundToInt().coerceAtLeast(1), (frame.height * scale).roundToInt().coerceAtLeast(1), true)
    } else {
      frame
    }
    val w = scaled.width
    val h = scaled.height
    val pixels = IntArray(w * h)
    scaled.getPixels(pixels, 0, w, 0, 0, w, h)
    if (scaled !== frame) scaled.recycle()
    val bytes = ByteArray(w * h * 3)
    pixels.forEachIndexed { i, p ->
      bytes[i * 3] = (p shr 16).toByte()
      bytes[i * 3 + 1] = (p shr 8).toByte()
      bytes[i * 3 + 2] = p.toByte()
    }
    return Rgb(bytes, w, h)
  }

  private fun free() {
    if (handle != 0L) {
      SmolVlmNative.nativeFree(handle)
      handle = 0L
      Diagnostics.log("smolvlm unloaded")
    }
  }

  override fun unload() {
    executor.execute { free() }
  }

  override fun unloadNow() {
    try {
      executor.submit { free() }.get(30, TimeUnit.SECONDS)
    } catch (e: Exception) {
      Diagnostics.log("smolvlm unload failed: ${e.message}")
    }
  }

  private fun scheduleUnload() {
    unloadTask?.cancel(false)
    unloadTask = executor.schedule({ free() }, IDLE_UNLOAD_S, TimeUnit.SECONDS)
  }
}
