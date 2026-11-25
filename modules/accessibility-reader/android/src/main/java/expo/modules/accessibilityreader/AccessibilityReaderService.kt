package expo.modules.accessibilityreader

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.view.Display
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.inputmethod.InputMethodManager
import androidx.core.app.NotificationCompat
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.ByteArrayOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.Executors

/**
 * Watches which app is in front (package name only, for every app) and, while an enabled
 * target app (Instagram / YouTube / TikTok) is in front, runs a [CaptureSession].
 * Everything is stored natively so capture keeps working after the app is swiped from recents.
 * Frames stay in memory and are never written to disk.
 */
class AccessibilityReaderService : AccessibilityService(), CaptureSession.Host {
  private val mainHandler = Handler(Looper.getMainLooper())
  private val screenshotThread = Executors.newSingleThreadExecutor()
  private val storeThread = Executors.newSingleThreadExecutor()

  // Work can arrive after the service stopped: a model answer for a reel (models run up to a minute)
  // or Android delivering a screenshot. Handing it to a shut-down executor throws
  // RejectedExecutionException on a thread nobody catches, which kills the whole app. Seen when the
  // user turned the accessibility service off while a model was busy. Late work is dropped instead.
  private val screenshotExecutor = safeExecutor(screenshotThread, "screenshot")
  private val storeExecutor = safeExecutor(storeThread, "store")

  private fun safeExecutor(target: java.util.concurrent.ExecutorService, name: String) =
    java.util.concurrent.Executor { task ->
      try {
        target.execute(task)
      } catch (e: java.util.concurrent.RejectedExecutionException) {
        Diagnostics.log("$name work after the service stopped, dropped")
      }
    }

  private lateinit var session: CaptureSession
  private lateinit var badge: OverlayBadge
  /** How the phone is held, only while a session runs (for in-bed minutes). Never stored raw. */
  private var posture: PostureSensor? = null
  private var recognizer: TextRecognizer? = null
  /** Per app: was the previous finished item a video (used to count blank skims between videos). */
  private val lastWasVideo = HashMap<String, Boolean>()
  private var imePackages: Set<String> = emptySet()
  private var pendingLeaveCheck: Runnable? = null

  /** While a session runs: about once a second, is the target app still in front? (FrontCheck) */
  private var frontMisses = 0
  private val frontWatch = object : Runnable {
    override fun run() {
      val current = session.app ?: return
      val ignored = imePackages + setOf("com.android.systemui", packageName)
      val front = try {
        rootInActiveWindow?.let { root -> root.packageName?.toString().also { root.recycle() } }
      } catch (_: Exception) {
        null
      }
      val (leave, misses) = FrontCheck.shouldLeave(FrontCheck.verdict(front, current, ignored), frontMisses)
      frontMisses = misses
      if (leave) {
        frontMisses = 0
        BrainrotBox.hide(this@AccessibilityReaderService)
        LyingBox.hide(this@AccessibilityReaderService)
        session.leave("foreground is ${front ?: "another app"}")
        return
      }
      mainHandler.postDelayed(this, FRONT_CHECK_MS)
    }
  }

  private val uiLabels = setOf(
    "like", "share", "follow", "comment", "subscribe",
    "home", "search", "reels", "shorts",
    "create", "you", "save", "remix", "more actions", "subscriptions",
    "notifications", "video progress", "please wait", "new content available",
    "subscriptions: new content is available", "+", "vera is on"
  )

  // Screen off or locked: stop at once (no screenshots of the lock screen). The next window
  // event from the target app after unlocking starts the session again.
  private val screenReceiver = object : android.content.BroadcastReceiver() {
    override fun onReceive(context: android.content.Context, intent: Intent) {
      if (intent.action == Intent.ACTION_SCREEN_OFF && ::session.isInitialized) {
        session.leave("screen off")
      }
      // The session stop already stops it; this also covers a screen off with no session.
      if (intent.action == Intent.ACTION_SCREEN_OFF) posture?.stop("screen off")
    }
  }

  // Kept as a field: SharedPreferences holds listeners weakly.
  private val prefsListener = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
    mainHandler.post { onPrefsChanged(key) }
  }

  override fun onServiceConnected() {
    super.onServiceConnected()
    serviceInfo = serviceInfo?.apply {
      eventTypes =
        AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED or
          AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED or
          AccessibilityEvent.TYPE_VIEW_SCROLLED
      feedbackType = AccessibilityServiceInfo.FEEDBACK_GENERIC
      flags = flags or
        AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS or
        AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS
      notificationTimeout = 100
      // Only the target apps: no events from any other app (banking apps flag services that can
      // watch them). Leaving is noticed by FrontCheck while a session runs.
      packageNames = ServicePrefs.APP_BY_PACKAGE.keys.toTypedArray()
    }
    session = CaptureSession(mainHandler, this)
    badge = OverlayBadge(this)
    posture = PostureSensor(this, mainHandler) { displayRotation() }
    // OCR is a bonus: if ML Kit cannot start, capture still runs on caption text alone.
    recognizer = try {
      TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
    } catch (e: Throwable) {
      Diagnostics.log("ocr unavailable: ${e.message}")
      null
    }
    imePackages = loadImePackages()
    ServicePrefs.prefs(this).registerOnSharedPreferenceChangeListener(prefsListener)
    registerReceiver(screenReceiver, android.content.IntentFilter(Intent.ACTION_SCREEN_OFF))
    Diagnostics.serviceConnected = true
    running = java.lang.ref.WeakReference(this)
    Diagnostics.log("service connected sdk=${Build.VERSION.SDK_INT} model=${Build.MANUFACTURER} ${Build.MODEL}")
    postStatusNotification()
    // The next batch waiting in the store, while Vera is on top (SortActivity or the app).
    Triage.onDrained = { if (AppVisibility.visible) onVeraInFront() }
    storeExecutor.execute {
      NativeStore.get(this).prune()
      // Whether this phone has Gemini Nano, without waiting for the app to ask (NanoModel).
      try {
        NanoModel.refresh(this)
      } catch (e: Exception) {
        Diagnostics.log("nano status at start failed: ${e.message}")
      }
      try {
        recoverModelQueue()
      } catch (e: Exception) {
        Diagnostics.log("model queue recovery failed: ${e.message}")
      }
    }
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null || !::session.isInitialized) return
    val pkg = event.packageName?.toString() ?: return
    val type = event.eventType
    val app = ServicePrefs.APP_BY_PACKAGE[pkg]

    if (app == null) {
      // With the packageNames filter this should not happen; kept in case a phone ignores the filter.
      // Another app came to the front. Only the package name is used; its content is never read.
      // The brainrot box belongs to the feed: it closes when the user goes somewhere else.
      if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && pkg != packageName && !isIgnoredForLeave(pkg)) {
        BrainrotBox.hide(this)
        LyingBox.hide(this)
      }
      if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && session.app != null && !isIgnoredForLeave(pkg)) {
        scheduleLeaveCheck(pkg)
      }
      return
    }

    if (ServicePrefs.isPaused(this) || !ServicePrefs.isAppEnabled(this, app)) {
      if (session.app == app) session.leave("paused or disabled")
      return
    }

    when (type) {
      AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED -> enterIfActive(app)
      AccessibilityEvent.TYPE_VIEW_SCROLLED -> {
        if (session.app != app) enterIfActive(app)
        if (session.app == app) session.onScroll(vertical = !isHorizontalScroll(event))
      }
      AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED -> {
        if (session.app != app) enterIfActive(app) else session.onContentChanged()
      }
    }
  }

  /**
   * Product carousels, photo galleries and scrolling song titles scroll sideways nonstop. They are
   * not a swipe to the next video and must not hide the real (vertical) swipes.
   */
  private fun isHorizontalScroll(event: AccessibilityEvent): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return false
    val dx = event.scrollDeltaX
    val dy = event.scrollDeltaY
    return dx != 0 && dx != -1 && (dy == 0 || dy == -1)
  }

  override fun onInterrupt() {}

  override fun onUnbind(intent: Intent?): Boolean {
    teardown()
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    teardown()
    screenshotThread.shutdownNow()
    storeThread.shutdown()
    super.onDestroy()
  }

  private fun teardown() {
    if (!Diagnostics.serviceConnected) return
    Diagnostics.serviceConnected = false
    running = null
    if (::session.isInitialized) {
      session.leave("service stopped")
      session.destroy()
    }
    if (::badge.isInitialized) badge.hide()
    posture?.stop("service stopped")
    BrainrotBox.hide(this)
    LyingBox.hide(this)
    ServicePrefs.prefs(this).unregisterOnSharedPreferenceChangeListener(prefsListener)
    try {
      unregisterReceiver(screenReceiver)
    } catch (_: IllegalArgumentException) {
    }
    recognizer?.close()
    recognizer = null
    (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).cancel(NOTIFICATION_ID)
  }

  // ---- foreground tracking -------------------------------------------------------------------

  private fun enterIfActive(app: String) {
    // Guards against picture-in-picture / background windows of a target app.
    if (activeApp() != app) return
    pendingLeaveCheck?.let { mainHandler.removeCallbacks(it) }
    pendingLeaveCheck = null
    session.enter(app)
  }

  /** Window events can arrive before the active window updates, so confirm a moment later. */
  private fun scheduleLeaveCheck(pkg: String) {
    pendingLeaveCheck?.let { mainHandler.removeCallbacks(it) }
    val check = Runnable {
      pendingLeaveCheck = null
      val current = session.app ?: return@Runnable
      if (activeApp() != current) session.leave("foreground is $pkg")
    }
    pendingLeaveCheck = check
    mainHandler.postDelayed(check, LEAVE_CONFIRM_MS)
  }

  private fun isIgnoredForLeave(pkg: String): Boolean =
    pkg == "com.android.systemui" || pkg in imePackages

  private fun loadImePackages(): Set<String> = try {
    getSystemService(InputMethodManager::class.java)
      .enabledInputMethodList.map { it.packageName }.toSet()
  } catch (_: Exception) {
    emptySet()
  }

  private fun onPrefsChanged(key: String?) {
    if (!::session.isInitialized) return
    val paused = ServicePrefs.isPaused(this)
    if (key == ServicePrefs.KEY_PAUSED) {
      postStatusNotification()
      if (paused) {
        session.leave("paused")
      } else {
        activeApp()?.let { if (ServicePrefs.isAppEnabled(this, it)) session.enter(it) }
      }
    }
    val current = session.app
    if (current != null && !ServicePrefs.isAppEnabled(this, current)) session.leave("app switched off")
  }

  // ---- CaptureSession.Host -------------------------------------------------------------------

  override fun activeApp(): String? {
    val root = rootInActiveWindow ?: return null
    val pkg = root.packageName?.toString()
    root.recycle()
    return ServicePrefs.APP_BY_PACKAGE[pkg]
  }

  override fun collectTexts(app: String): List<String>? {
    val root = rootInActiveWindow ?: return null
    if (ServicePrefs.APP_BY_PACKAGE[root.packageName?.toString()] != app) {
      root.recycle()
      return null
    }
    val collected = LinkedHashSet<String>()
    walkNode(root, collected)
    root.recycle()
    return collected.toList()
  }

  override fun onSessionChanged(app: String?) {
    mainHandler.removeCallbacks(frontWatch)
    frontMisses = 0
    if (app != null) mainHandler.postDelayed(frontWatch, FRONT_CHECK_MS)
    if (app == null) badge.hide() else badge.show(ServicePrefs.isPaused(this))
    // After a session: one gentle offer to sort what was just watched (SortNotice). A moment later,
    // so the last video is stored first.
    if (app == null) mainHandler.postDelayed({
      storeExecutor.execute {
        try {
          SortNotice.maybeNotify(this, NativeStore.get(this).countWaiting(System.currentTimeMillis() - RECOVER_WINDOW_MS))
        } catch (_: Exception) {
        }
      }
    }, SORT_NOTICE_DELAY_MS)
    // Sensors run only while a target video app is in front, for battery.
    if (app == null) posture?.stop("session stop") else posture?.start()
  }

  private fun displayRotation(): Int = try {
    getSystemService(android.hardware.display.DisplayManager::class.java)
      ?.getDisplay(Display.DEFAULT_DISPLAY)?.rotation ?: 0
  } catch (_: Exception) {
    0
  }

  /**
   * A video counts as lying down when the phone was mostly held lying down during it, at any hour
   * (PostureSensor, InBed; our estimate). It is in bed only when also started between 21:00 and
   * 06:00 (LyingWindows.inBed). Main thread.
   */
  private fun lyingDown(reel: FinishedReel): Boolean = posture?.mostlyLying(reel.startTs, reel.endTs) == true

  override fun captureFrame(onResult: (FrameResult?) -> Unit) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
      onResult(null)
      return
    }
    try {
      takeScreenshot(
        Display.DEFAULT_DISPLAY,
        screenshotExecutor,
        object : TakeScreenshotCallback {
          override fun onSuccess(screenshot: ScreenshotResult) {
            processScreenshot(screenshot, onResult)
          }

          override fun onFailure(errorCode: Int) {
            Diagnostics.shotFailed(errorCode)
            mainHandler.post { onResult(null) }
          }
        }
      )
    } catch (e: Exception) {
      Diagnostics.log("takeScreenshot threw: ${e.message}")
      onResult(null)
    }
  }

  override fun loadRecentReels(): String? = RecentReels.load(this)

  override fun saveRecentReels(json: String) = RecentReels.save(this, json)

  override fun onReelFinished(reel: FinishedReel) {
    Diagnostics.reelsFlushed += 1
    Diagnostics.lastFlushAt = System.currentTimeMillis()
    Diagnostics.log(
      "reel app=${reel.app} dwell=${reel.dwellMs}ms texts=${reel.texts.size} " +
        "ocr=${reel.ocrTexts.size} frames=${reel.frameCount}"
    )
    val picture = !VideoText.isVideo(reel.app, reel.texts + reel.ocrTexts) && VideoText.isPictureInFeed(
      reel.app, reel.texts, reel.ocrTexts, reel.boundedBySwipes, lastWasVideo[reel.app] == true, reel.framesSeen, reel.cuts
    )
    if (picture) Diagnostics.log("picture post in the feed app=${reel.app} dwell=${reel.dwellMs}ms: counted as a video")
    val isVideo = picture || VideoText.isVideo(reel.app, reel.texts + reel.ocrTexts)
    val hasContent = VideoText.content(reel.texts, reel.ocrTexts).isNotBlank()
    // A very fast skim inside the video feed: swiped in and swiped away before the app loaded any
    // caption. Count it as a skimmed video, but only between two videos so menus never count.
    val blankSkim = !isVideo && !hasContent && reel.boundedBySwipes && lastWasVideo[reel.app] == true &&
      reel.dwellMs < Triage.config(this).watchMinMs
    lastWasVideo[reel.app] = isVideo || blankSkim
    if (blankSkim) {
      Diagnostics.log("blank skim app=${reel.app} dwell=${reel.dwellMs}ms: counted, not sent to the model")
      storeReel(reel, RuleClassifier.Result(Labels.OTHER, 0.0, "rules", Tones.NEUTRAL, triage = "glance", signals = "blank_skim"))
      return
    }
    // Everything is captured. Screens that do not look like a video (login prompts, menus, story
    // trays, photo posts) are saved for review but skip the model and are not counted.
    if (!isVideo) {
      Diagnostics.log("non-video screen app=${reel.app}: stored, not sent to the model")
      storeReel(reel, RuleClassifier.Result("other", 0.0, NOT_VIDEO, Tones.NEUTRAL, triage = "not_video"), countable = false)
      return
    }
    // Ads are stored for review but not counted as videos and never sent to the model.
    if (VideoText.isAd(reel.texts)) {
      // Still counted as an ad seen (the "ad" daily flag), with any shopping push in its text.
      val content = ContentSignals.fromText(reel.texts, reel.ocrTexts).copy(ad = true)
      storeReel(reel, RuleClassifier.Result("other", 0.9, "rules", Tones.NEUTRAL, ai = false, triage = "ad", content = content), countable = false)
      return
    }
    // The same reel again (the app was reopened on it, or the user swiped back up): it was
    // already counted and labelled, so it is stored for review only.
    if (reel.rewatch) {
      Diagnostics.log("rewatch app=${reel.app}: stored, not counted again")
      storeReel(reel, RuleClassifier.Result(Labels.OTHER, 0.0, "rules", Tones.NEUTRAL, triage = "rewatch"), countable = false)
      return
    }
    val selected = Classifiers.selected(this)
    val model = Classifiers.active(this)
    // The picker on the Capture screen decides: Gemini Nano when this phone has it, otherwise the rules.
    val deviceOk = model?.available(this) == true
    // Store and count right away, so counts, limits and check-ins are live. Triage decides from
    // cheap signals whether the slow model is worth asking at all; if so it refines the row later.
    val instantStarted = System.nanoTime()
    val rules = RuleClassifier.classify((reel.texts + reel.ocrTexts).joinToString(" "), reel.startTs)
    val decision = Triage.decide(this, reel, rules)
    val instantMs = (System.nanoTime() - instantStarted) / 1e6
    val askModel = decision.askModel && deviceOk
    if (!askModel) {
      val result = if (decision.result.triage == "queued") decision.result.copy(triage = "rules") else decision.result
      storeReel(reel, result) { id, stored ->
        // A chosen model that could not run (not downloaded, low battery) is logged as such.
        val gate = if (result.triage == "rules" && selected != Classifiers.RULES) "not_ready" else result.triage
        EvalLog.record(
          this,
          EvalLog.Row(id, reel, selected, "rules", gate, stored.tone == "brainrot", stored.ai, instantMs = instantMs)
        )
      }
      decision.cacheKey?.let { key ->
        if (result.triage == "signals") storeExecutor.execute {
          try {
            NativeStore.get(this).cacheLabel(key, result.tone == "brainrot", result.ai, "signals", result.content)
          } catch (_: Exception) {
          }
        }
      }
      return
    }
    storeReel(reel, decision.result, keepFrames = true) { id, stored ->
      val refine = modelRefiner(reel, id, stored)
      Triage.enqueue(
        this, reel, id, stored, decision.cacheKey,
        onStart = markPending(id, "model_running"), onDeferred = deferRow(reel, id), onDone = refine
      )
    }
  }

  /**
   * What happens when the model is done with a stored video: its row gets the better label. When
   * the model never ran (dropped from a full queue, no model, battery low) the instant label stays
   * and the row stops showing "waiting for the model".
   */
  private fun modelRefiner(reel: FinishedReel, id: Long, stored: RuleClassifier.Result): (RuleClassifier.Result?) -> Unit = { better ->
    reel.frames.forEach { it.recycle() }
    storeExecutor.execute {
      // The model is done with this video (labelled, failed or dropped): its saved screenshots go.
      FrameStash.delete(this, id)
      try {
        if (better != null) {
          val cls = withDistressNet(reel, better)
          NativeStore.get(this).relabel(id, reel, stored, cls)
          mainHandler.post { AccessibilityReaderModule.emitContentEvent(toPayload(reel, cls)) }
          // Brainrot the model found counts toward this session's level (and can open the box).
          try {
            WellbeingWatch.onRelabel(this, reel, stored.tone, cls.tone, stored.ai, cls.ai)
          } catch (e: Exception) {
            Diagnostics.log("wellbeing relabel failed: ${e.message}")
          }
        } else {
          NativeStore.get(this).setPendingState(id, "rules")
        }
      } catch (e: Exception) {
        Diagnostics.log("relabel failed: ${e.message}")
      }
    }
  }

  /**
   * Gemini Nano could not run because Vera was not in front. The row keeps its instant label and
   * stays queued for the pass when the user opens Vera (onVeraInFront). Its screenshots are saved
   * for that pass in Vera's private storage (FrameStash), then released from memory.
   */
  private fun deferRow(reel: FinishedReel, id: Long): () -> Unit = {
    storeExecutor.execute {
      try {
        val saved = FrameStash.save(this, id, reel.frames)
        if (saved > 0) Diagnostics.log("frames kept for later: row=$id frames=$saved")
        val store = NativeStore.get(this)
        store.setPendingState(id, "queued")
        // Enough waiting: the sorting checkpoint (SortNotice, at most a few a day).
        SortNotice.maybeCheckpoint(this, store.countWaiting(System.currentTimeMillis() - RECOVER_WINDOW_MS))
      } catch (_: Exception) {
      } finally {
        reel.frames.forEach { it.recycle() }
      }
    }
  }

  /** The user opened Vera: Gemini Nano can run now, so the videos waiting for it go first. */
  fun onVeraInFront() {
    SortNotice.cancel(this)
    storeExecutor.execute {
      try {
        recoverModelQueue()
      } catch (e: Exception) {
        Diagnostics.log("model queue on open failed: ${e.message}")
      }
    }
  }

  /** Records that the model started on a row, so a crash during the call can be told apart. */
  private fun markPending(id: Long, state: String): () -> Unit = {
    storeExecutor.execute {
      try {
        NativeStore.get(this).setPendingState(id, state)
      } catch (_: Exception) {
      }
    }
  }

  /**
   * The model queue lives in memory, so a restart of the service (Android reclaiming memory, an
   * update, the user toggling accessibility) would leave videos waiting forever. On start, videos
   * from the last day that never got their model answer are queued again from their stored text.
   */
  private fun recoverModelQueue() {
    val store = NativeStore.get(this)
    val now = System.currentTimeMillis()
    // One batch the size of the model queue, so none are dropped; the next comes when it empties.
    val pending = store.takePending(now - RECOVER_WINDOW_MS, minOf(RECOVER_LIMIT, Triage.config(this).queueMax.coerceAtLeast(1)))
    // Rows older than the window were just settled on their rules label: their screenshots go.
    FrameStash.prune(this, now)
    if (pending.isEmpty()) return
    val deviceOk = Classifiers.active(this)?.available(this) == true
    val inFlight = Triage.inFlightIds()
    var queued = 0
    for (p in pending) {
      if (p.id in inFlight) continue
      if (!deviceOk) {
        store.setPendingState(p.id, "rules")
        FrameStash.delete(this, p.id)
        continue
      }
      val key = Classifiers.scopedKey(this, TriageSignals.contentKey(p.reel.app, VideoText.content(p.reel.texts, p.reel.ocrTexts)))
      // A row the model was already working on when the service died gets one more try.
      val state = if (p.wasRunning) "model_retry" else "model_running"
      Triage.enqueue(
        this, p.reel, p.id, p.stored, key,
        onStart = markPending(p.id, state), onDeferred = deferRow(p.reel, p.id), onDone = modelRefiner(p.reel, p.id, p.stored)
      )
      queued++
    }
    Diagnostics.log("model queue recovered: ${pending.size} waiting, $queued queued again, model ready=$deviceOk")
    // The screenshots saved for these rows are read one video at a time when the model reaches it
    // (Triage.pump), so a long queue never holds them all in memory.
  }

  /** Safety net: keyword-detected distress wins even if a model called it something milder. */
  private fun withDistressNet(reel: FinishedReel, result: RuleClassifier.Result): RuleClassifier.Result {
    val keywordTone = Tones.fromText((reel.texts + reel.ocrTexts).joinToString(" ").lowercase())
    return if (keywordTone == "distress" && result.tone != "distress") result.copy(tone = "distress") else result
  }

  /**
   * Stores and counts a reel. Frames are recycled here unless [keepFrames] (a model still needs
   * them; the caller recycles them when it is done). [onStored] runs on the store thread with the row id.
   */
  private fun storeReel(
    reel: FinishedReel,
    result: RuleClassifier.Result,
    countable: Boolean = true,
    keepFrames: Boolean = false,
    onStored: ((Long, RuleClassifier.Result) -> Unit)? = null
  ) {
    if (!keepFrames) reel.frames.forEach { it.recycle() }
    val cls = withDistressNet(reel, result)
    val lying = countable && lyingDown(reel)
    // The stored "in_bed" daily flag stays night-only; lying at any hour feeds the lying-down check-ins.
    val inBed = LyingWindows.inBed(lying, reel.startTs)
    if (lying) Diagnostics.log("lying down app=${reel.app} dwell=${reel.dwellMs}ms inBed=$inBed")
    storeExecutor.execute {
      var id = -1L
      try {
        id = NativeStore.get(this).insert(reel, cls, countable, inBed = inBed)
      } catch (e: Exception) {
        Diagnostics.log("store insert failed: ${e.message}")
      }
      try {
        if (countable) WellbeingWatch.onReel(this, reel, cls.tone, cls.ai, inBed = inBed, lying = lying)
      } catch (e: Exception) {
        Diagnostics.log("wellbeing watch failed: ${e.message}")
      }
      mainHandler.post { AccessibilityReaderModule.emitContentEvent(toPayload(reel, cls)) }
      if (onStored != null) {
        if (id >= 0) onStored(id, cls) else reel.frames.forEach { it.recycle() }
      }
    }
  }

  // ---- screenshot processing (runs on screenshotExecutor) ------------------------------------

  private fun processScreenshot(screenshot: ScreenshotResult, onResult: (FrameResult?) -> Unit) {
    val buffer = screenshot.hardwareBuffer
    var full: Bitmap? = null
    try {
      val hardware = Bitmap.wrapHardwareBuffer(buffer, screenshot.colorSpace)
      // Copy to a software bitmap before closing the buffer (closing first fails on some devices).
      full = hardware?.copy(Bitmap.Config.ARGB_8888, false)
      hardware?.recycle()
    } catch (e: Exception) {
      Diagnostics.log("bitmap copy failed: ${e.message}")
    } finally {
      buffer.close()
    }

    val source = full?.let { cropSystemBars(it) }
    if (source == null) {
      Diagnostics.shotsFailed += 1
      mainHandler.post { onResult(null) }
      return
    }
    Diagnostics.shotsOk += 1

    val small = scaleToWidth(source, FRAME_WIDTH)
    val hash = dHash(small)
    val thumb = encodeThumbBase64(small)
    val statsStart = System.nanoTime()
    val (detail, spread) = pictureStats(small)
    statsNs += System.nanoTime() - statsStart
    if (++statsCount % 10 == 0) Diagnostics.log("frame scoring avg ${"%.2f".format(java.util.Locale.ROOT, statsNs / statsCount / 1e6)} ms over $statsCount frames")
    fun result(lines: List<String>) = FrameResult(small, hash, lines, thumb, FramePick.score(detail, spread, lines.size))
    val ocrClient = recognizer
    if (ocrClient == null) {
      source.recycle()
      mainHandler.post { onResult(result(emptyList())) }
      return
    }

    val task0 = try {
      ocrClient.process(InputImage.fromBitmap(source, 0))
    } catch (e: Throwable) {
      Diagnostics.log("ocr failed: ${e.message}")
      source.recycle()
      mainHandler.post { onResult(result(emptyList())) }
      return
    }
    task0
      .addOnCompleteListener { task ->
        val lines = if (task.isSuccessful) {
          task.result.textBlocks
            .flatMap { it.text.split('\n') }
            .map { it.trim() }
            .filter { shouldKeepText(it) }
            .distinct()
        } else {
          emptyList()
        }
        source.recycle()
        // ML Kit completes on the main thread.
        onResult(result(lines))
      }
  }

  /**
   * Cuts the status bar (clock, battery, notification icons) and the navigation bar off a
   * screenshot, so they never reach OCR or the model. Recycles [full] when it makes a copy.
   */
  private fun cropSystemBars(full: Bitmap): Bitmap {
    fun dimen(name: String): Int {
      val id = resources.getIdentifier(name, "dimen", "android")
      return if (id > 0) resources.getDimensionPixelSize(id) else 0
    }
    val top = dimen("status_bar_height").coerceIn(0, full.height / 8)
    val bottom = dimen("navigation_bar_height").coerceIn(0, full.height / 8)
    val height = full.height - top - bottom
    if ((top == 0 && bottom == 0) || height <= 0) return full
    return try {
      Bitmap.createBitmap(full, 0, top, full.width, height).also { if (it !== full) full.recycle() }
    } catch (e: Exception) {
      full
    }
  }

  private fun scaleToWidth(source: Bitmap, width: Int): Bitmap {
    if (source.width <= width) return source.copy(Bitmap.Config.ARGB_8888, false)
    val height = (source.height.toFloat() / source.width * width).toInt().coerceAtLeast(1)
    return Bitmap.createScaledBitmap(source, width, height, true)
  }

  @Volatile private var statsNs = 0L
  @Volatile private var statsCount = 0

  /** Detail and brightness spread of a frame, on a 64 px wide grayscale copy (for FramePick). */
  private fun pictureStats(bitmap: Bitmap): Pair<Double, Double> = try {
    val w = 64
    val h = (bitmap.height.toFloat() / bitmap.width * w).toInt().coerceIn(2, 256)
    val tiny = Bitmap.createScaledBitmap(bitmap, w, h, true)
    val px = IntArray(w * h)
    tiny.getPixels(px, 0, w, 0, 0, w, h)
    if (tiny !== bitmap) tiny.recycle()
    val luma = IntArray(px.size) { luma(px[it]) / 1000 } // 0..255
    FramePick.detail(luma, w, h) to FramePick.spread(luma)
  } catch (e: Exception) {
    0.0 to FramePick.BLANK_STD
  }

  /** 64-bit difference hash, used to drop near-identical frames of the same reel. */
  private fun dHash(bitmap: Bitmap): Long {
    val tiny = Bitmap.createScaledBitmap(bitmap, 9, 8, true)
    var hash = 0L
    var bit = 0
    for (y in 0 until 8) {
      for (x in 0 until 8) {
        if (luma(tiny.getPixel(x, y)) > luma(tiny.getPixel(x + 1, y))) hash = hash or (1L shl bit)
        bit += 1
      }
    }
    tiny.recycle()
    return hash
  }

  private fun luma(c: Int) = Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114

  private fun encodeThumbBase64(source: Bitmap): String? = try {
    val targetHeight = (source.height.toFloat() / source.width * THUMB_WIDTH).toInt().coerceAtLeast(1)
    val scaled = Bitmap.createScaledBitmap(source, THUMB_WIDTH, targetHeight, true)
    val stream = ByteArrayOutputStream()
    scaled.compress(Bitmap.CompressFormat.JPEG, 80, stream)
    if (scaled !== source) scaled.recycle()
    Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)
  } catch (_: Exception) {
    null
  }

  // ---- text extraction -----------------------------------------------------------------------

  private fun walkNode(node: AccessibilityNodeInfo, out: MutableSet<String>) {
    // Skip off-screen nodes (e.g. neighbouring pages in the Shorts pager).
    if (!node.isVisibleToUser) return

    val text = node.text?.toString()?.trim().orEmpty()
    val desc = node.contentDescription?.toString()?.trim().orEmpty()

    if (shouldKeepText(text)) out.add(text)
    if (shouldKeepText(desc)) out.add(desc)

    for (i in 0 until node.childCount) {
      val child = node.getChild(i) ?: continue
      walkNode(child, out)
      child.recycle()
    }
  }

  private fun shouldKeepText(raw: String): Boolean {
    val value = raw.trim()
    if (value.isEmpty()) return false
    if (value.startsWith("@")) return false
    if (value.matches(COUNT_RE)) return false
    if (value.matches(CLOCK_RE)) return false
    if (uiLabels.contains(value.lowercase(Locale.US))) return false
    return true
  }

  private fun toPayload(reel: FinishedReel, cls: RuleClassifier.Result): Map<String, Any?> {
    val combined = LinkedHashSet<String>().apply {
      addAll(reel.texts)
      addAll(reel.ocrTexts)
    }
    return mapOf(
      "reelId" to reel.reelId,
      "app" to reel.app,
      "ts" to iso(reel.startTs),
      "startTs" to reel.startTs.toDouble(),
      "endTs" to reel.endTs.toDouble(),
      "dwellMs" to reel.dwellMs.toDouble(),
      "texts" to combined.toList(),
      "ocrTexts" to reel.ocrTexts,
      "frameOcrUsed" to (reel.frameCount > 0 || reel.ocrTexts.isNotEmpty()),
      "frameCount" to reel.frameCount,
      "behaviorHint" to mapOf("scrollVelocity" to reel.scrollVelocity),
      "category" to cls.category,
      "tone" to cls.tone,
      "aiGenerated" to cls.ai,
      "sentiment" to cls.content.sentiment,
      "informational" to cls.content.informational,
      "isAd" to cls.content.ad,
      "clickbait" to cls.content.clickbait,
      "shopping" to cls.content.shopping,
      "triage" to cls.triage,
      "confidence" to cls.confidence,
      "model" to cls.model,
      "thumbBase64" to reel.thumbBase64
    )
  }

  // ---- status notification -------------------------------------------------------------------

  /**
   * A plain ongoing notification with Pause / Resume. No startForeground: an accessibility service
   * is already kept alive by the system, and dataSync foreground services time out on Android 15.
   */
  private fun postStatusNotification() {
    val manager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Capture status", NotificationManager.IMPORTANCE_LOW).apply {
          description = "Shows whether Vera is reading short videos"
        }
      )
    }
    try {
      manager.notify(NOTIFICATION_ID, buildNotification(ServicePrefs.isPaused(this)))
    } catch (_: SecurityException) {
      // POST_NOTIFICATIONS not granted yet; the app asks for it.
    }
  }

  private fun buildNotification(paused: Boolean): Notification {
    val toggle = PendingIntent.getBroadcast(
      this,
      1,
      Intent(this, ControlReceiver::class.java).setAction(ControlReceiver.ACTION_TOGGLE_PAUSE),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val openApp = packageManager.getLaunchIntentForPackage(packageName)?.let {
      PendingIntent.getActivity(this, 2, it, PendingIntent.FLAG_IMMUTABLE)
    }
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle(if (paused) "Vera is paused" else "Vera is on")
      .setContentText(
        if (paused) "Nothing is read until you resume."
        else "Reading short videos in the apps you chose. It stays on this phone."
      )
      .setSmallIcon(R.drawable.ic_stat_vera)
      .setLargeIcon(BitmapFactory.decodeResource(resources, R.drawable.mascot))
      .setOngoing(true)
      .setContentIntent(openApp)
      .addAction(0, if (paused) "Resume" else "Pause", toggle)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .build()
  }

  private fun iso(ms: Long): String {
    val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
    sdf.timeZone = TimeZone.getTimeZone("UTC")
    return sdf.format(Date(ms))
  }

  companion object {
    /** The live service, for the adb-only debug commands in EvalReceiver. Cleared on destroy. */
    @Volatile var running: java.lang.ref.WeakReference<AccessibilityReaderService>? = null

    private const val CHANNEL_ID = "sukoon_capture_status"
    private const val NOTIFICATION_ID = 1001
    private const val LEAVE_CONFIRM_MS = 300L
    private const val FRONT_CHECK_MS = 1_000L
    private const val FRAME_WIDTH = 512
    /** After a restart, videos from this long ago that still wait for the model are queued again. */
    private const val RECOVER_WINDOW_MS = FrameStash.MAX_AGE_MS
    private const val RECOVER_LIMIT = 30
    private const val SORT_NOTICE_DELAY_MS = 3_000L
    /** Model label for a stored screen that was not a video (never classified or counted). */
    const val NOT_VIDEO = "not_video"
    private const val THUMB_WIDTH = 200
    private val COUNT_RE = Regex("^\\d+[KkMm]?$")
    private val CLOCK_RE = Regex("^\\d{1,2}:\\d{2}(\\s?\\d*)?$") // clock / status bar
  }
}
