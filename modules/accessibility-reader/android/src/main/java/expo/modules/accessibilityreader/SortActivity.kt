package expo.modules.accessibilityreader

import android.accessibilityservice.AccessibilityService
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.widget.LinearLayout
import android.widget.ProgressBar
import java.util.concurrent.Executors

/**
 * A see-through Vera screen over the video app, so Gemini Nano can sort the videos waiting for it.
 *
 * Why a screen and not the overlay: AICore only runs Gemini Nano for the app on top of the screen.
 * While someone scrolls, the video app is on top, so videos keep their instant rules label and wait
 * in the store ("queued", with their screenshots in FrameStash). While this screen is up, Vera is on
 * top and Triage sorts them, a batch at a time, until none are left or the screen closes. The video
 * app behind is paused and resumes where it was when the screen closes.
 *
 * Four ways it opens, never more often than the boxes and limits allow:
 *  - brainrot / lying: the check-in boxes themselves (BrainrotBox, LyingBox), on phones with Nano;
 *  - checkpoint: SORT_EVERY_VIDEOS (20) videos are waiting (at most SORT_MAX_PER_DAY a day, BoxGate);
 *  - session: the notification after a scrolling session (SortNotice).
 */
class SortActivity : Activity() {
  private val main = Handler(Looper.getMainLooper())
  private var mode = MODE_SESSION
  private var gateKind: String? = null
  private lateinit var panel: SortPanel
  private var closed = false

  private val tick = object : Runnable {
    override fun run() {
      panel.update(SortProgress.snapshot())
      main.postDelayed(this, 500)
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    window.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
    // The dim layer runs under the status and navigation bars, like the overlay.
    @Suppress("DEPRECATION")
    window.decorView.systemUiVisibility =
      View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
    @Suppress("DEPRECATION")
    window.statusBarColor = Color.TRANSPARENT
    @Suppress("DEPRECATION")
    window.navigationBarColor = Color.TRANSPARENT
    mode = intent.getStringExtra(EXTRA_MODE) ?: MODE_SESSION
    val minutes = intent.getIntExtra(EXTRA_MINUTES, 0)
    val limit = intent.getIntExtra(EXTRA_LIMIT, 0)
    val window = intent.getStringExtra(EXTRA_WINDOW) ?: LyingWindows.NIGHT
    gateKind = when (mode) {
      MODE_BRAINROT -> "brainrot"
      MODE_LYING -> window
      MODE_CHECKPOINT -> GATE_SORT
      else -> null
    }
    panel = SortPanel(this)
    val close = { closeScreen() }
    val home = { goHome() }
    val card = when (mode) {
      MODE_BRAINROT -> BrainrotBox.card(this, minutes, limit, close, home, extra = panel.view)
      MODE_LYING -> LyingBox.card(this, window, minutes, limit, close, home, extra = panel.view)
      MODE_CHECKPOINT -> checkpointCard(intent.getIntExtra(EXTRA_COUNT, 0), close, home)
      else -> sessionCard(close)
    }
    setContentView(BoxViews.scrim(this, card))
    current = java.lang.ref.WeakReference(this)
    Diagnostics.log("sort screen opened: $mode")
  }

  override fun onResume() {
    super.onResume()
    AppVisibility.visible = true
    // Counts what waits, then lets the service hand it to Triage (Vera is on top now).
    SortProgress.start(this)
    AccessibilityReaderService.running?.get()?.onVeraInFront()
    main.post(tick)
  }

  override fun onPause() {
    super.onPause()
    AppVisibility.visible = false
    main.removeCallbacks(tick)
  }

  override fun onStop() {
    super.onStop()
    // Home, recents or the screen going off: the screen is gone for good, like the overlay.
    if (!isFinishing) closeScreen()
  }

  override fun onDestroy() {
    super.onDestroy()
    releaseGate()
    if (current?.get() === this) current = null
  }

  @Deprecated("Back closes the screen like Keep watching")
  override fun onBackPressed() {
    closeScreen()
  }

  private fun closeScreen() {
    if (closed) return
    closed = true
    SortProgress.stop()
    releaseGate()
    Diagnostics.log("sort screen closed: $mode, ${SortProgress.snapshot().done} sorted")
    finish()
    overridePendingTransition(0, 0)
  }

  private fun releaseGate() {
    gateKind?.let { BoxGate.closed(it) }
    gateKind = null
  }

  private fun goHome() {
    val svc = AccessibilityReaderService.running?.get()
    if (svc != null) svc.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)
    else startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  private fun checkpointCard(count: Int, close: () -> Unit, home: () -> Unit): View {
    val v = BoxViews(this)
    return v.card(
      listOf(
        v.mascot(R.drawable.mascot),
        v.title("Quick check"),
        v.label(
          if (count > 0) "Lumi here. You have watched about $count videos since they were last sorted."
          else "Lumi here. Some videos are waiting to be sorted.",
          16f, BoxViews.INK2
        ),
        v.label("Gemini Nano sorts them on this phone while this is open. Nothing you watch leaves the phone.", 14f, BoxViews.MUTED),
        panel.view,
        v.button("Take a break", primary = true) {
          close()
          if (!Lumi.openBreaks(this, "sort")) home()
        },
        v.button("Keep watching", primary = false) { close() }
      )
    )
  }

  private fun sessionCard(close: () -> Unit): View {
    val v = BoxViews(this)
    return v.card(
      listOf(
        v.mascot(R.drawable.mascot),
        v.title("Your last session"),
        v.label("Lumi is sorting the videos you just watched.", 16f, BoxViews.INK2),
        v.label("Gemini Nano does it on this phone. Nothing you watch leaves the phone.", 14f, BoxViews.MUTED),
        panel.view,
        v.button("Open Vera", primary = true) {
          close()
          packageManager.getLaunchIntentForPackage(packageName)?.let { startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
        },
        v.button("Done", primary = false) { close() }
      )
    )
  }

  companion object {
    const val MODE_BRAINROT = "brainrot"
    const val MODE_LYING = "lying"
    const val MODE_CHECKPOINT = "checkpoint"
    const val MODE_SESSION = "session"
    const val GATE_SORT = "sort"
    private const val EXTRA_MODE = "mode"
    private const val EXTRA_MINUTES = "minutes"
    private const val EXTRA_LIMIT = "limit"
    private const val EXTRA_WINDOW = "window"
    private const val EXTRA_COUNT = "count"

    @Volatile private var current: java.lang.ref.WeakReference<SortActivity>? = null

    /** Boxes use this screen only when Gemini Nano can sort; otherwise they stay overlays. */
    fun hostsBoxes(): Boolean = NanoModel.isReady()

    fun intent(ctx: Context, mode: String, minutes: Int = 0, limit: Int = 0, window: String? = null, count: Int = 0): Intent =
      Intent(ctx, SortActivity::class.java)
        .putExtra(EXTRA_MODE, mode)
        .putExtra(EXTRA_MINUTES, minutes)
        .putExtra(EXTRA_LIMIT, limit)
        .putExtra(EXTRA_COUNT, count)
        .apply { window?.let { putExtra(EXTRA_WINDOW, it) } }
        // NO_USER_ACTION: the video app is not told the user left, so it pauses behind the screen
        // instead of jumping into picture-in-picture and playing on.
        .addFlags(
          Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION or
            Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS or Intent.FLAG_ACTIVITY_NO_USER_ACTION
        )

    /** Opens the screen; false when it could not, so the caller falls back to the overlay. */
    fun open(ctx: Context, mode: String, minutes: Int = 0, limit: Int = 0, window: String? = null, count: Int = 0): Boolean = try {
      ctx.startActivity(intent(ctx, mode, minutes, limit, window, count))
      true
    } catch (e: Exception) {
      Diagnostics.log("sort screen could not open ($mode): ${e.message}")
      false
    }

    /** Closes the screen if it is up (the service stopping, the box being hidden). */
    fun dismiss() {
      current?.get()?.let { a -> a.runOnUiThread { a.closeScreen() } }
    }

    val isOpen: Boolean get() = current?.get()?.let { !it.isFinishing } == true
  }
}

/** The progress block inside the card: "Sorting 7 of 12 on this phone" and what was found. */
class SortPanel(ctx: Context) {
  private val v = BoxViews(ctx)
  private val status = v.label("Getting ready to sort.", 15f, BoxViews.INK, bold = true)
  private val bar = ProgressBar(ctx, null, android.R.attr.progressBarStyleHorizontal).apply {
    max = 100
    isIndeterminate = false
    progressDrawable = android.graphics.drawable.LayerDrawable(
      arrayOf(
        GradientDrawable().apply { cornerRadius = v.dp(4).toFloat(); setColor(BoxViews.TRACK) },
        android.graphics.drawable.ClipDrawable(
          GradientDrawable().apply { cornerRadius = v.dp(4).toFloat(); setColor(BoxViews.PRIMARY) },
          android.view.Gravity.START, android.graphics.drawable.ClipDrawable.HORIZONTAL
        )
      )
    ).apply {
      setId(0, android.R.id.background)
      setId(1, android.R.id.progress)
    }
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
  }
  private val found = v.label("", 14f, BoxViews.INK2)

  val view: View = LinearLayout(ctx).apply {
    orientation = LinearLayout.VERTICAL
    setPadding(v.dp(16), v.dp(14), v.dp(16), v.dp(14))
    background = GradientDrawable().apply { cornerRadius = v.dp(16).toFloat(); setColor(BoxViews.SUNK) }
    addView(status)
    addView(bar, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, v.dp(8)).apply { topMargin = v.dp(10) })
    addView(found, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = v.dp(8) })
    accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
  }

  fun update(s: SortProgress.Snapshot) {
    val text = SortProgress.statusLine(s)
    if (status.text != text) status.text = text
    bar.visibility = if (s.total > 0) View.VISIBLE else View.GONE
    bar.progress = if (s.total > 0) (100 * s.done / s.total).coerceIn(0, 100) else 0
    val f = SortProgress.foundLine(s)
    found.text = f
    found.visibility = if (f.isEmpty()) View.GONE else View.VISIBLE
  }
}

/**
 * What the sorting screen shows: how many videos waited when it opened, how many Nano has answered
 * since, and what it found. Fed by Triage (onLabelled) on the model thread.
 */
object SortProgress {
  data class Snapshot(val counting: Boolean, val total: Int, val done: Int, val brainrot: Int, val ai: Int)

  @Volatile private var counting = false
  @Volatile private var active = false
  @Volatile private var total = 0
  @Volatile private var done = 0
  @Volatile private var brainrot = 0
  @Volatile private var ai = 0
  private val counter = Executors.newSingleThreadExecutor()

  fun snapshot() = Snapshot(counting, total, done, brainrot, ai)

  /** A new screen: counts what waits (off the main thread) and starts listening. */
  /** Debug only (EvalReceiver --ez demo true): the next screen plays a made-up run of [n] videos. */
  @Volatile var demoNext = 0

  fun start(ctx: Context) {
    if (active) return
    val demo = demoNext
    if (demo > 0) {
      demoNext = 0
      active = true
      counting = false
      total = demo
      done = 0; brainrot = 0; ai = 0
      Thread {
        for (i in 1..demo) {
          Thread.sleep(700)
          if (!active) return@Thread
          done = i
          if (i % 3 != 0) brainrot++
          if (i % 5 == 0) ai++
        }
      }.start()
      return
    }
    active = true
    counting = true
    done = 0
    brainrot = 0
    ai = 0
    total = 0
    val app = ctx.applicationContext
    counter.execute {
      total = try {
        NativeStore.get(app).countWaiting(System.currentTimeMillis() - FrameStash.MAX_AGE_MS)
      } catch (_: Exception) {
        0
      }
      counting = false
    }
  }

  fun stop() {
    active = false
  }

  /** Triage finished one video (result null: it kept its instant label). */
  fun onLabelled(result: RuleClassifier.Result?) {
    if (!active) return
    done++
    if (done > total) total = done
    if (result?.triage == "model") {
      if (result.tone == "brainrot") brainrot++
      if (result.ai == true) ai++
    }
  }

  fun statusLine(s: Snapshot): String = when {
    s.counting -> "Getting ready to sort."
    s.total == 0 -> "Every video is sorted."
    s.done >= s.total -> "Sorted ${s.total} ${if (s.total == 1) "video" else "videos"} on this phone."
    else -> "Sorting on this phone: ${s.done} of ${s.total}"
  }

  fun foundLine(s: Snapshot): String {
    if (s.done == 0) return ""
    val parts = buildList {
      add("${s.brainrot} brainrot")
      add("${s.ai} made with AI")
    }
    return "So far: ${parts.joinToString(", ")}"
  }
}

/**
 * When to offer the sorting screen outside the check-ins: the checkpoint after SORT_EVERY_VIDEOS
 * waiting videos, and one notification after a session. Limits live in prefs (Remote Config).
 */
object SortNotice {
  private const val CHANNEL_ID = "vera_sorting"
  private const val NOTIFICATION_ID = 7400
  private const val PREF_CHECK_DAY = "sort_checkpoint_day"
  private const val PREF_CHECK_COUNT = "sort_checkpoint_count"
  private const val PREF_LAST_NOTICE = "sort_last_notice_ms"
  private const val NOTICE_COOLDOWN_MS = 30 * 60_000L

  fun every(ctx: Context) = ServicePrefs.prefs(ctx).getInt("sort_every_videos", 20).coerceIn(0, 500)
  fun maxPerDay(ctx: Context) = ServicePrefs.prefs(ctx).getInt("sort_max_per_day", 3).coerceIn(0, 20)
  fun noticeMin(ctx: Context) = ServicePrefs.prefs(ctx).getInt("sort_notice_min", 5).coerceIn(0, 500)

  /** Pure: may the checkpoint open now? */
  fun checkpointDue(waiting: Int, every: Int, usedToday: Int, maxPerDay: Int): Boolean =
    every > 0 && waiting >= every && usedToday < maxPerDay

  /** Store thread, after a video was queued for Nano while the video app is in front. */
  fun maybeCheckpoint(svc: AccessibilityService, waiting: Int) {
    val prefs = ServicePrefs.prefs(svc)
    val today = DayKeys.of(System.currentTimeMillis())
    val used = if (prefs.getString(PREF_CHECK_DAY, null) == today) prefs.getInt(PREF_CHECK_COUNT, 0) else 0
    if (!checkpointDue(waiting, every(svc), used, maxPerDay(svc))) return
    if (!NanoModel.isReady() || Diagnostics.sessionApp == null || SortActivity.isOpen) return
    Handler(Looper.getMainLooper()).post {
      if (!BoxGate.reserve(SortActivity.GATE_SORT)) return@post
      if (SortActivity.open(svc, SortActivity.MODE_CHECKPOINT, count = waiting)) {
        prefs.edit().putString(PREF_CHECK_DAY, today).putInt(PREF_CHECK_COUNT, used + 1).apply()
      } else {
        BoxGate.release(SortActivity.GATE_SORT)
      }
    }
  }

  /** Store thread, a moment after a session ended: one gentle notification if enough waits. */
  fun maybeNotify(ctx: Context, waiting: Int) {
    val min = noticeMin(ctx)
    if (min <= 0 || waiting < min || !NanoModel.isReady()) return
    val prefs = ServicePrefs.prefs(ctx)
    val now = System.currentTimeMillis()
    if (now - prefs.getLong(PREF_LAST_NOTICE, 0L) < NOTICE_COOLDOWN_MS) return
    prefs.edit().putLong(PREF_LAST_NOTICE, now).apply()
    post(ctx, waiting)
  }

  private fun post(ctx: Context, waiting: Int) {
    val manager = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Sorting your videos", NotificationManager.IMPORTANCE_DEFAULT).apply {
          description = "After a scrolling session, Lumi offers to sort what you watched on this phone"
        }
      )
    }
    val open = PendingIntent.getActivity(
      ctx, NOTIFICATION_ID, SortActivity.intent(ctx, SortActivity.MODE_SESSION),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val notification = Lumi.builder(
      ctx, CHANNEL_ID, "Sort what you just watched?",
      "$waiting videos are waiting. Tap and Lumi sorts them on this phone in a moment."
    )
      .setContentIntent(open)
      .setAutoCancel(true)
      .build()
    try {
      manager.notify(NOTIFICATION_ID, notification)
      Diagnostics.log("sort notice posted: $waiting waiting")
    } catch (_: SecurityException) {
      // Notifications not allowed.
    }
  }

  /** Debug (EvalReceiver, adb only): the notification as it would go out, without guards. */
  fun debugNotify(ctx: Context, waiting: Int) = post(ctx, waiting)

  /** The user opened the sorting screen or Vera: the notice is no longer needed. */
  fun cancel(ctx: Context) {
    try {
      (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(NOTIFICATION_ID)
    } catch (_: Exception) {
    }
  }
}
