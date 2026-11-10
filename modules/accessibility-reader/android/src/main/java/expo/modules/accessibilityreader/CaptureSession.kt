package expo.modules.accessibilityreader

import android.graphics.Bitmap
import android.os.Handler
import java.util.UUID

/** One frame from a screenshot tick: a 512px in-memory bitmap, its dHash, the OCR lines and its FramePick score. */
class FrameResult(
  val bitmap: Bitmap,
  val hash: Long,
  val ocrTexts: List<String>,
  val thumbBase64: String?,
  val score: Double = 0.0
)

/** A reel/short/video the user saw, closed when the on-screen content changes or the user leaves. */
data class FinishedReel(
  val reelId: String,
  val app: String,
  val startTs: Long,
  val endTs: Long,
  val dwellMs: Long,
  val texts: List<String>,
  val ocrTexts: List<String>,
  val frameCount: Int,
  val thumbBase64: String?,
  val scrollVelocity: String,
  /** Up to MAX_FRAMES distinct frames, best first (FramePick): the model gets the first. The sink must recycle them. */
  val frames: List<Bitmap>,
  /** Screenshots taken while this reel was on screen (one per tick). */
  val framesSeen: Int = 0,
  /** Consecutive screenshots that looked clearly different: a cheap measure of fast cuts. */
  val cuts: Int = 0,
  /** Swiped in and swiped away: an item in a vertical video feed, even if no text loaded. */
  val boundedBySwipes: Boolean = false,
  /** The same reel was on screen in this app a few minutes ago (app reopened, or swiped back up). */
  val rewatch: Boolean = false
)

/**
 * Runs on the main thread. While the user is in an enabled target app it ticks every 1.5s:
 * reads the accessibility text, takes a screenshot, OCRs it and groups everything per reel.
 * Ticking pauses after IDLE_MS with no scroll and no reel change, and resumes on the next one.
 * Unlike the old debounce, accessibility events never postpone a tick (Instagram fires
 * content-changed events nonstop while a reel plays, which starved the debounce).
 */
class CaptureSession(private val handler: Handler, private val host: Host) {

  interface Host {
    /** App key ("instagram"...) of the active window, or null if unknown / not a target. */
    fun activeApp(): String?
    /** Visible a11y texts of the active window if it belongs to [app], else null. */
    fun collectTexts(app: String): List<String>?
    /** Take a screenshot; result is delivered on the main thread (null on failure). */
    fun captureFrame(onResult: (FrameResult?) -> Unit)
    fun onSessionChanged(app: String?)
    fun onReelFinished(reel: FinishedReel)
    /** Recently seen reels saved by [saveRecentReels], so a restart does not forget them. */
    fun loadRecentReels(): String? = null
    fun saveRecentReels(json: String) {}
  }

  private inner class ReelBuilder(
    val app: String,
    var keySet: Set<String>,
    val startTs: Long = System.currentTimeMillis(),
    /** The reel began with a swipe (not a first open or a text change without scrolling). */
    val startedBySwipe: Boolean = false
  ) {
    val id: String = UUID.randomUUID().toString()
    val texts = LinkedHashSet<String>()
    val ocr = LinkedHashSet<String>()
    val frames = ArrayList<Bitmap>()
    val hashes = ArrayList<Long>()
    val scores = ArrayList<Double>()
    var framesSeen = 0
    var cuts = 0
    var lastHash: Long? = null
    var thumb: String? = null
    var scrollVelocity = "unknown"
  }

  var app: String? = null
    private set

  private var ticking = false
  private var lastActivityAt = 0L
  private var lastReelChangeAt = 0L
  private var lastIdleCheckAt = 0L
  private var unknownActiveTicks = 0
  private var frameInFlight = false
  private var frameStartedAt = 0L
  private var frameToken = 0
  private var reel: ReelBuilder? = null

  /** The last few reels per app, to spot a reel seen again. Loaded from storage on first use. */
  private val recent: ReelKeys.RecentList by lazy {
    ReelKeys.RecentList.decode(try { host.loadRecentReels() } catch (_: Exception) { null })
  }

  private fun remember(app: String, key: Set<String>, end: Long) {
    recent.remember(app, key, end)
    try {
      host.saveRecentReels(recent.encode())
    } catch (e: Exception) {
      Diagnostics.log("recent reels not saved: ${e.message}")
    }
  }

  private val tick = object : Runnable {
    override fun run() {
      if (!ticking) return
      onTick()
      if (ticking) handler.postDelayed(this, TICK_MS)
    }
  }

  fun enter(newApp: String) {
    if (app == newApp) {
      markActivity()
      return
    }
    if (app != null) leave("switch to $newApp")
    app = newApp
    unknownActiveTicks = 0
    Diagnostics.sessionApp = newApp
    Diagnostics.log("session start app=$newApp")
    host.onSessionChanged(newApp)
    markActivity()
  }

  fun leave(reason: String) {
    val current = app ?: return
    stopTicking()
    flushReel()
    app = null
    Diagnostics.sessionApp = null
    Diagnostics.log("session stop app=$current reason=$reason")
    host.onSessionChanged(null)
  }

  /**
   * A swipe is the most precise reel boundary we get: the apps update their text a second or more
   * later. Remember when it happened and read the screen again soon instead of on the next tick.
   */
  fun onScroll(vertical: Boolean = true) {
    markActivity()
    if (!vertical) return // a carousel or gallery inside the video, not the next video
    val now = System.currentTimeMillis()
    if (now - lastScrollAt > SCROLL_DEBOUNCE_MS) {
      lastSwipeAt = now
      swipeStartAt = now
    }
    lastScrollAt = now
    if (ticking) {
      handler.removeCallbacks(tick)
      handler.postDelayed(tick, AFTER_SWIPE_MS)
    }
  }

  private var lastScrollAt = 0L
  /** Start of the latest swipe gesture. Unlike lastScrollAt, playing videos cannot keep refreshing it. */
  private var swipeStartAt = 0L
  private var lastSwipeAt = 0L

  /** Content changed while idle: cheap throttled check whether a new reel is on screen. */
  fun onContentChanged() {
    val current = app ?: return
    if (ticking) return
    val now = System.currentTimeMillis()
    if (now - lastIdleCheckAt < IDLE_CHECK_MS) return
    lastIdleCheckAt = now
    val texts = host.collectTexts(current) ?: return
    if (isNewReel(keyOf(texts))) markActivity()
  }

  fun destroy() {
    stopTicking()
    reel?.frames?.forEach { it.recycle() }
    reel = null
    app = null
  }

  private fun markActivity() {
    lastActivityAt = System.currentTimeMillis()
    if (!ticking && app != null) {
      ticking = true
      Diagnostics.ticking = true
      handler.post(tick)
    }
  }

  private fun stopTicking() {
    ticking = false
    Diagnostics.ticking = false
    handler.removeCallbacks(tick)
  }

  private fun onTick() {
    val current = app ?: return stopTicking()
    val now = System.currentTimeMillis()
    Diagnostics.lastTickAt = now

    // Safety net for missed window events: stop if another app is clearly in front.
    val active = host.activeApp()
    if (active == null) {
      unknownActiveTicks += 1
      if (unknownActiveTicks >= 3) leave("no target window")
      return
    }
    unknownActiveTicks = 0
    if (active != current) {
      leave("active app is $active")
      return
    }

    val texts = host.collectTexts(current)
    if (texts != null) {
      val key = keyOf(texts)
      if (isNewReel(key)) {
        // Use the swipe time as the boundary when the swipe belongs to this change.
        val previous = reel
        val swipe = lastSwipeAt
        val bySwipe = swipe > 0 && now - swipe <= SWIPE_MATCH_MS && (previous == null || swipe > previous.startTs)
        val boundary = if (bySwipe) swipe else now
        flushReel(boundary, endedBySwipe = bySwipe)
        if (bySwipe) lastSwipeAt = 0L
        val gap = boundary - lastReelChangeAt
        lastReelChangeAt = boundary
        lastActivityAt = now
        reel = ReelBuilder(current, key, startTs = boundary, startedBySwipe = bySwipe).apply {
          scrollVelocity = if (gap < FAST_REEL_MS) "fast" else "slow"
        }
      }
      reel?.texts?.addAll(texts)
    }

    val target = reel
    // Watchdog: a screenshot or OCR result that never returns must not block later frames.
    if (frameInFlight && now - frameStartedAt > FRAME_TIMEOUT_MS) {
      Diagnostics.log("frame timed out, continuing")
      frameInFlight = false
    }
    // No screenshot in a reel's first FRAME_DELAY_MS: a skipped reel never gets one, and a frame
    // taken right after a swipe (when the app has not updated its text yet) can no longer land on
    // the previous reel. The quick tick after a swipe still reads the text to find the boundary.
    val settled = target != null && now - target.startTs >= FRAME_DELAY_MS && now - swipeStartAt >= FRAME_DELAY_MS
    if (target != null && settled && !frameInFlight) {
      frameInFlight = true
      frameStartedAt = now
      val token = ++frameToken
      host.captureFrame { frame ->
        if (token != frameToken) {
          frame?.bitmap?.recycle()
          return@captureFrame
        }
        frameInFlight = false
        attachFrame(target, frame)
      }
    }

    if (now - lastActivityAt > IDLE_MS) {
      Diagnostics.log("idle, ticking paused app=$current")
      stopTicking()
    }
  }

  private fun attachFrame(target: ReelBuilder, frame: FrameResult?) {
    if (frame == null) return
    // The reel may have closed while OCR ran; its OCR text is still worth keeping only if open.
    if (reel !== target) {
      frame.bitmap.recycle()
      return
    }
    if (target.ocr.size < MAX_OCR_LINES) target.ocr.addAll(frame.ocrTexts)
    if (target.thumb == null) target.thumb = frame.thumbBase64
    target.framesSeen += 1
    target.lastHash?.let { if (hamming(it, frame.hash) > CUT_DISTANCE) target.cuts += 1 }
    target.lastHash = frame.hash

    // Keep the best MAX_FRAMES distinct frames across the whole reel, not the first ones.
    val distinct = target.hashes.none { hamming(it, frame.hash) <= DHASH_SAME }
    val slot = if (distinct) FramePick.slotFor(target.scores, frame.score, MAX_FRAMES) else FramePick.DROP
    when (slot) {
      FramePick.DROP -> frame.bitmap.recycle()
      FramePick.KEEP_APPEND -> {
        target.frames.add(frame.bitmap)
        target.hashes.add(frame.hash)
        target.scores.add(frame.score)
      }
      else -> {
        target.frames[slot].recycle()
        target.frames[slot] = frame.bitmap
        target.hashes[slot] = frame.hash
        target.scores[slot] = frame.score
      }
    }
  }

  private fun flushReel(end: Long = System.currentTimeMillis(), endedBySwipe: Boolean = false) {
    val r = reel ?: return
    reel = null
    if (r.texts.isEmpty() && r.ocr.isEmpty()) {
      r.frames.forEach { it.recycle() }
      return
    }
    val rewatch = recent.seen(r.app, r.keySet, end)
    remember(r.app, r.keySet, end)
    host.onReelFinished(
      FinishedReel(
        reelId = r.id,
        app = r.app,
        startTs = r.startTs,
        endTs = end,
        dwellMs = end - r.startTs,
        texts = r.texts.toList(),
        ocrTexts = r.ocr.toList(),
        frameCount = r.frames.size,
        thumbBase64 = r.thumb,
        scrollVelocity = r.scrollVelocity,
        frames = FramePick.bestFirst(r.scores).map { r.frames[it] },
        framesSeen = r.framesSeen,
        cuts = r.cuts,
        boundedBySwipes = r.startedBySwipe && endedBySwipe,
        rewatch = rewatch
      )
    )
  }

  private fun isNewReel(key: Set<String>): Boolean {
    val recentSwipe = lastSwipeAt > 0 && System.currentTimeMillis() - lastSwipeAt <= SWIPE_MATCH_MS
    return ReelKeys.isNewReel(key, reel?.keySet, recentSwipe)
  }

  private fun keyOf(texts: List<String>): Set<String> = ReelKeys.keyOf(texts)

  private fun hamming(a: Long, b: Long) = java.lang.Long.bitCount(a xor b)

  companion object {
    const val TICK_MS = 1_500L
    /** No screenshots until a reel has been on screen this long (same as the skim limit, WATCH_MIN). */
    const val FRAME_DELAY_MS = 1_500L
    /** Scroll events closer than this belong to one swipe. */
    private const val SCROLL_DEBOUNCE_MS = 600L
    /** After a swipe, read the screen this soon instead of waiting for the next tick. */
    private const val AFTER_SWIPE_MS = 450L
    /** A text change up to this long after a swipe is that swipe's reel change. */
    private const val SWIPE_MATCH_MS = 3_500L
    /** dHash distance above which two consecutive screenshots count as a cut. */
    private const val CUT_DISTANCE = 20
    private const val FRAME_TIMEOUT_MS = 6_000L
    private const val IDLE_MS = 4_000L
    private const val IDLE_CHECK_MS = 500L
    private const val FAST_REEL_MS = 2_000L
    private const val MAX_FRAMES = 3
    private const val MAX_OCR_LINES = 60
    private const val DHASH_SAME = 6
    // Reel key thresholds live in ReelKeys.
  }
}
