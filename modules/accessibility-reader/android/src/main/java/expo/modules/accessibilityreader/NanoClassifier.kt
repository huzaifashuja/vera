package expo.modules.accessibilityreader

import android.app.ActivityManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.os.Handler
import android.os.Looper
import android.os.Process
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.InferenceSource
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.OnDeviceModelOption
import com.google.firebase.ai.ai
import com.google.firebase.ai.ondevice.DownloadStatus
import com.google.firebase.ai.ondevice.FirebaseAIOnDevice
import com.google.firebase.ai.ondevice.OnDeviceModelStatus
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.PublicPreviewAPI
import com.google.firebase.ai.type.content
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Gemini Nano on the phone, through Firebase AI Logic in ONLY_ON_DEVICE mode: labels a finished
 * video from its caption, on-screen text and up to four screenshots: brainrot, AI-made, and what
 * kind of content it is (mood, informational, ad, clickbait, shopping push). Nano takes a single
 * image per call, so two to four screenshots go as one 2x2 grid ([nanoImage]).
 *
 * Never the cloud. What someone watches stays on the phone, so there is no cloud fallback here on
 * purpose: on phones without Nano, or while Nano cannot run, videos keep their instant rules label
 * (RuleClassifier, Triage). The daily plan is the part of Vera that uses cloud Gemini
 * (src/plan/ai/generatePlan.ts), and it only sees daily totals.
 *
 * On-device inference only runs while Vera itself is in the foreground (an AICore rule). Videos
 * are captured while another app is in front, so a call made then is deferred: the row keeps its
 * rules label and stays queued, and it is labelled when the user opens Vera
 * (AccessibilityReaderModule, OnActivityEntersForeground). Its screenshots wait for that pass in
 * Vera's private storage (FrameStash) and are deleted once the model is done with the video.
 */
@OptIn(PublicPreviewAPI::class)
object NanoClassifier : ReelModel {
  override val id = NanoModel.PACK

  private const val LONG_EDGE = 512
  /** Nano takes one image per call, so up to this many screenshots go as one 2x2 grid. */
  const val GRID_CELLS = 4
  private const val GRID_GAP = 4
  private const val CALL_TIMEOUT_MS = 30_000L

  private val executor = Executors.newSingleThreadExecutor { task ->
    Thread({
      Process.setThreadPriority(5)
      task.run()
    }, "nano")
  }

  @Volatile private var model: GenerativeModel? = null

  override fun modelName(ctx: Context) = "gemini-nano"
  override fun seesImages(ctx: Context) = true
  override fun available(ctx: Context): Boolean = NanoModel.isReady() && Battery.ok(ctx)

  private fun model(ctx: Context): GenerativeModel {
    model?.let { return it }
    if (FirebaseApp.getApps(ctx).isEmpty()) FirebaseApp.initializeApp(ctx)
    // The model name is only used by the cloud modes; ONLY_ON_DEVICE never calls the cloud.
    return Firebase.ai(backend = GenerativeBackend.googleAI()).generativeModel(
      modelName = "gemini-3.5-flash-lite",
      onDeviceConfig = OnDeviceConfig(
        mode = InferenceMode.ONLY_ON_DEVICE,
        // Seven short lines ("CLICKBAIT: no" is about 4 tokens each), with room to spare.
        maxOutputTokens = 64,
        temperature = 0f,
        modelOption = NanoModel.option(ctx)
      )
    ).also { model = it }
  }

  override fun submitFlags(ctx: Context, reel: FinishedReel, maxFrames: Int, done: (FlagsOutcome) -> Unit) {
    executor.execute { done(score(ctx.applicationContext, reel, maxFrames)) }
  }

  private fun score(ctx: Context, reel: FinishedReel, maxFrames: Int): FlagsOutcome {
    val started = System.currentTimeMillis()
    // Nano takes a single image: the best frames CaptureSession kept (best first), one alone or
    // up to four in a 2x2 grid.
    val shots = reel.frames.filterNot { it.isRecycled }.take(maxFrames.coerceIn(0, GRID_CELLS))
    val frame = nanoImage(shots)
    val images = if (frame != null) shots.size else 0
    val prompt = NanoPrompt.build(NanoPrompt.text(reel), images)
    return try {
      val response = runBlocking {
        withTimeout(CALL_TIMEOUT_MS) {
          model(ctx).generateContent(content {
            frame?.let { image(it) }
            text(prompt)
          })
        }
      }
      val raw = response.text?.trim().orEmpty()
      // ONLY_ON_DEVICE never answers from the cloud; checked anyway so a change in the SDK can
      // never quietly send someone's videos off the phone.
      if (response.inferenceSource != InferenceSource.ON_DEVICE) {
        Diagnostics.log("nano answered from ${response.inferenceSource}: ignored")
        return failed(started, "error: not on device", images)
      }
      val answer = NanoPrompt.parse(raw)
      val total = System.currentTimeMillis() - started
      Diagnostics.log("nano flags in ${total}ms images=$images: $raw")
      FlagsOutcome(
        flags = if (answer.brainrot == null && answer.ai == null) null else answer.brainrot to answer.ai,
        raw = raw.take(200),
        content = answer.content.takeIf { it != ContentSignals.UNKNOWN },
        inferenceMs = total, totalMs = total, backend = "gemini-nano", frames = images
      )
    } catch (e: Throwable) {
      val inFront = appInFront(ctx)
      Diagnostics.log("nano failed (vera in front=$inFront): ${e.message}")
      if (!inFront) {
        // Expected while another app is in front: try again when the user opens Vera.
        FlagsOutcome(flags = null, raw = "deferred: vera not in front", totalMs = System.currentTimeMillis() - started, backend = "gemini-nano", deferred = true)
      } else {
        failed(started, "error: ${e.message}".take(300), images)
      }
    } finally {
      if (frame != null && shots.none { it === frame }) frame.recycle()
    }
  }

  private fun failed(started: Long, raw: String, images: Int): FlagsOutcome {
    val total = System.currentTimeMillis() - started
    return FlagsOutcome(flags = null, raw = raw, totalMs = total, inferenceMs = total, backend = "gemini-nano", frames = images)
  }

  private fun scaled(frame: Bitmap): Bitmap {
    val scale = LONG_EDGE.toDouble() / max(frame.width, frame.height)
    if (scale >= 1.0) return frame
    return Bitmap.createScaledBitmap(
      frame, (frame.width * scale).roundToInt().coerceAtLeast(1), (frame.height * scale).roundToInt().coerceAtLeast(1), true
    )
  }

  /**
   * The one image Nano gets: the screenshot itself when there is one, or two to four of them in a
   * 2x2 grid, best first, left to right then top to bottom. Every cell is the size of the best
   * frame at 512 px on its long side, so each screenshot keeps the detail one alone had; a cell
   * without a screenshot stays black. Null when there is no screenshot.
   */
  private fun nanoImage(shots: List<Bitmap>): Bitmap? {
    if (shots.isEmpty()) return null
    if (shots.size == 1) return scaled(shots[0])
    val scale = minOf(1.0, LONG_EDGE.toDouble() / max(shots[0].width, shots[0].height))
    val cellW = (shots[0].width * scale).roundToInt().coerceAtLeast(1)
    val cellH = (shots[0].height * scale).roundToInt().coerceAtLeast(1)
    val grid = Bitmap.createBitmap(2 * cellW + GRID_GAP, 2 * cellH + GRID_GAP, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(grid)
    canvas.drawColor(Color.BLACK)
    val paint = Paint(Paint.FILTER_BITMAP_FLAG)
    shots.take(GRID_CELLS).forEachIndexed { i, shot ->
      val left = (i % 2) * (cellW + GRID_GAP)
      val top = (i / 2) * (cellH + GRID_GAP)
      // Fit inside the cell, centred, so a frame of another shape is never stretched.
      val fit = minOf(cellW.toDouble() / shot.width, cellH.toDouble() / shot.height)
      val w = (shot.width * fit).roundToInt().coerceAtLeast(1)
      val h = (shot.height * fit).roundToInt().coerceAtLeast(1)
      val x = left + (cellW - w) / 2
      val y = top + (cellH - h) / 2
      canvas.drawBitmap(shot, null, Rect(x, y, x + w, y + h), paint)
    }
    return grid
  }

  /** Vera's own screen is in front (its process is a foreground one). */
  fun appInFront(ctx: Context): Boolean {
    val info = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(info)
    return info.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND && AppVisibility.visible
  }

  override fun unload() {
    // AICore owns the model's memory and frees it itself.
  }

  override fun unloadNow() = Unit
}

/** Whether Vera's screen is showing, set by AccessibilityReaderModule from the activity events. */
object AppVisibility {
  @Volatile var visible = false
}

/** The prompt and how its short answer is read. Pure, unit tested (NanoPromptTest). */
object NanoPrompt {
  data class Answer(
    val brainrot: Boolean?,
    val ai: Boolean?,
    val content: ContentSignals = ContentSignals.UNKNOWN
  )

  /** The video's caption, hashtags and on-screen text, short enough for Nano's 4000 token limit. */
  fun text(reel: FinishedReel): String =
    VideoText.content(reel.texts, reel.ocrTexts, maxChars = 600).replace("\n", " / ").ifBlank { "(no text)" }

  /** [images] is how many screenshots the image holds: 0 (no image), 1, or 2 to 4 in a 2x2 grid. */
  fun build(videoText: String, images: Int): String = buildString {
    append("You label one short video from a social media feed. ")
    when {
      images == 1 -> append("The image is a screenshot of the video. ")
      images > 1 ->
        append("The image is a 2x2 grid of $images screenshots of the same video, taken at different moments ")
          .append("(read left to right, then top to bottom; an empty cell is black). ")
    }
    append("The video's caption and on-screen text: \"").append(videoText.replace("\"", "'")).append("\"\n\n")
    append("Answer seven questions.\n")
    append("1. BRAINROT: is it low-effort, overstimulating content made only to keep people scrolling ")
    append("(random meme edits, nonsense trends, split-screen gameplay under unrelated audio, AI slop)? ")
    append("Tutorials, news, music, sport, comedy sketches and personal stories are not brainrot.\n")
    append("2. AI: is it made with AI (AI-generated images, video or voice)?\n")
    append("3. MOOD: how does it tend to leave the viewer feeling? positive (kind, funny, calm, encouraging), ")
    append("negative (sad, angry, alarming, mocking, envious) or neutral.\n")
    append("4. INFO: does it mainly teach or inform (how-to, explainer, news, facts, recipe)?\n")
    append("5. AD: is it an advert or paid promotion (sponsored, paid partnership, brand deal, #ad)?\n")
    append("6. CLICKBAIT: does it hook with an exaggerated or withheld promise to keep you watching ")
    append("('you won't believe', 'wait for the end', a shocking claim it does not back up)?\n")
    append("7. SHOPPING: does it push the viewer to buy or spend (product links, discount codes, prices, ")
    append("'link in bio', hauls, 'must-have' products)?\n\n")
    append("Reply with exactly seven lines and nothing else:\n")
    append("BRAINROT: yes or no\nAI: yes or no\nMOOD: positive, negative or neutral\n")
    append("INFO: yes or no\nAD: yes or no\nCLICKBAIT: yes or no\nSHOPPING: yes or no")
  }

  /** "NAME: yes" at the start of a line or after a space, so "explain: no" is not the AI line. */
  private fun line(name: String) = Regex("""(?:^|\n|\s)""" + name + """\s*[:=-]\s*(yes|no)""", RegexOption.IGNORE_CASE)

  private val BRAINROT = Regex("""brain\s*rot\s*[:=-]?\s*(yes|no)""", RegexOption.IGNORE_CASE)
  private val AI = line("ai")
  private val MOOD = Regex("""(?:^|\n|\s)mood\s*[:=-]\s*(positive|negative|neutral)""", RegexOption.IGNORE_CASE)
  private val INFO = line("info(?:rmational)?")
  private val AD = line("ad")
  private val CLICKBAIT = Regex("""click\s*bait\s*[:=-]?\s*(yes|no)""", RegexOption.IGNORE_CASE)
  private val SHOPPING = line("shopping")

  fun parse(raw: String): Answer {
    fun yes(m: MatchResult?): Boolean? = m?.groupValues?.get(1)?.lowercase()?.let { it == "yes" }
    return Answer(
      brainrot = yes(BRAINROT.find(raw)),
      ai = yes(AI.find(raw)),
      content = ContentSignals(
        sentiment = MOOD.find(raw)?.groupValues?.get(1)?.lowercase(),
        informational = yes(INFO.find(raw)),
        ad = yes(AD.find(raw)),
        clickbait = yes(CLICKBAIT.find(raw)),
        shopping = yes(SHOPPING.find(raw))
      )
    )
  }
}

/**
 * Gemini Nano's state on this phone. AICore downloads and owns the model (it is shared by every
 * app on the phone), so Vera only checks it and asks for the download; there is nothing to
 * pause or delete. The states match the old model pack so the Capture screen keeps working:
 * ready, downloading, absent (downloadable), unsupported (this phone has no Nano), error.
 */
@OptIn(PublicPreviewAPI::class)
object NanoModel {
  const val PACK = "nano"
  private const val PREF_PREVIEW = "nano_preview"

  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val handler = Handler(Looper.getMainLooper())
  private val downloading = AtomicBoolean(false)
  @Volatile private var status: OnDeviceModelStatus? = null
  @Volatile private var bytes = 0L
  @Volatile private var total = 0L
  @Volatile private var error: String? = null

  @Volatile var listener: ((Map<String, Any?>) -> Unit)? = null

  fun isReady(): Boolean = status == OnDeviceModelStatus.AVAILABLE

  /**
   * Gemini Nano 4 (PREVIEW) by default, as the contest asks; it needs the phone enrolled in the
   * AICore developer preview. STABLE (Nano v2/v3) when NANO_PREVIEW is off.
   */
  fun option(ctx: Context): OnDeviceModelOption =
    if (ServicePrefs.prefs(ctx).getBoolean(PREF_PREVIEW, true)) OnDeviceModelOption.PREVIEW else OnDeviceModelOption.STABLE

  /** Checks AICore. Blocks briefly; call off the main thread. */
  fun refresh(ctx: Context): Map<String, Any?> {
    if (!downloading.get()) {
      status = try {
        if (FirebaseApp.getApps(ctx).isEmpty()) FirebaseApp.initializeApp(ctx)
        runBlocking { withTimeout(10_000) { FirebaseAIOnDevice.checkStatus() } }
      } catch (e: Throwable) {
        error = e.message ?: e.javaClass.simpleName
        Diagnostics.log("nano status failed: $error")
        OnDeviceModelStatus.UNAVAILABLE
      }
    }
    return statusMap()
  }

  fun statusMap(): Map<String, Any?> {
    val state = when {
      downloading.get() || status == OnDeviceModelStatus.DOWNLOADING -> "downloading"
      status == OnDeviceModelStatus.AVAILABLE -> "ready"
      status == OnDeviceModelStatus.DOWNLOADABLE -> if (error != null) "error" else "absent"
      else -> "unsupported"
    }
    return mapOf(
      "pack" to PACK,
      "state" to state,
      "bytes" to bytes.toDouble(),
      "total" to total.toDouble(),
      "error" to if (state == "error") error else null,
      "ramGb" to 0.0
    )
  }

  /** Asks AICore for the model. Progress goes to [listener] (the Capture screen). */
  fun download(ctx: Context) {
    val app = ctx.applicationContext
    if (!downloading.compareAndSet(false, true)) return
    error = null
    emit()
    scope.launch {
      try {
        if (FirebaseApp.getApps(app).isEmpty()) FirebaseApp.initializeApp(app)
        FirebaseAIOnDevice.download().collect { s ->
          when (s) {
            is DownloadStatus.DownloadStarted -> { total = s.bytesToDownload; emit() }
            is DownloadStatus.DownloadInProgress -> { bytes = s.totalBytesDownloaded; emit() }
            is DownloadStatus.DownloadCompleted -> status = OnDeviceModelStatus.AVAILABLE
            is DownloadStatus.DownloadFailed -> error = "download failed"
            else -> Unit
          }
        }
      } catch (e: Throwable) {
        error = e.message ?: e.javaClass.simpleName
        Diagnostics.log("nano download failed: $error")
      } finally {
        downloading.set(false)
        refresh(app)
        emit()
      }
    }
  }

  fun setPreview(ctx: Context, on: Boolean) {
    ServicePrefs.prefs(ctx).edit().putBoolean(PREF_PREVIEW, on).apply()
  }

  private fun emit() {
    val l = listener ?: return
    val s = statusMap()
    handler.post { l(s) }
  }
}
