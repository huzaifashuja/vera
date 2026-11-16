package expo.modules.accessibilityreader

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.graphics.BitmapFactory
import android.os.Build
import androidx.core.app.NotificationCompat
import java.util.Calendar
import kotlin.math.roundToInt

/**
 * Watches what the user scrolls, per session, and sends a gentle nudge when a pattern crosses
 * its threshold (see ServicePrefs.NudgeConfig). Runs in the accessibility service, so it works
 * with the app swiped away. Called on the store thread for every finished reel.
 *
 * Guards: master switch, per-type switch, pause, a cooldown between nudges, a daily cap, and each
 * type at most once per session. A distress check-in skips the cooldown and cap but is sent at
 * most once a day.
 */
object WellbeingWatch {
  private const val SESSION_GAP_MS = 10 * 60_000L
  private const val CHANNEL_ID = "sukoon_nudges"
  private const val KEY_LAST_NUDGE = "nudge_last_ts"
  /** The night (InBed.nightOf) the in-bed check-in was last sent, so it goes out once a night. */
  private const val KEY_IN_BED_NIGHT = "nudge_in_bed_night"
  /** The evening (day key) the wind-down box was last sent, so it goes out once an evening. */
  private const val KEY_WINDDOWN_DAY = "nudge_winddown_day"
  /**
   * Default minutes in bed in one session before the in-bed check-in, when no plan or user value
   * was pushed (cfg.thresholds["in_bed"]). Kheirinejad and others 2022 (DOI 10.1007/s00779-022-01694-w):
   * "every 10 min of smartphone use in bed causes the awake time to increase by 9 min". The study
   * found the link; the direction of cause is not known.
   */
  private const val IN_BED_DEFAULT_MIN = 10.0

  /** Checked in this order; the first that is due wins, so heavier patterns come first. */
  private val ORDER = listOf("distress", "low_mood", "rage_bait", "doom_news", "brainrot", "comparison", "late_night", "long_session")

  private var lastEnd = 0L
  private var sessionStart = 0L
  private var sessionMs = 0L
  private var lateNightMs = 0L
  /**
   * Minutes watched lying down (PostureSensor estimate) in this session, any videos, per
   * LyingWindows window: NIGHT (the in-bed minutes), WINDDOWN and DAY. Separate from brainrot.
   * Sitting up does not reset it; a new session does.
   */
  private val lyingMs = HashMap<String, Long>()
  private val toneMs = HashMap<String, Long>()
  /** Minutes of brainrot or AI-made videos (Labels.isRot): the brainrot level and its box. */
  private var rotMs = 0L
  private var distressReels = 0
  private val sentThisSession = HashSet<String>()

  @Synchronized
  fun onReel(
    ctx: Context,
    reel: FinishedReel,
    tone: String,
    ai: Boolean? = null,
    inBed: Boolean = false,
    lying: Boolean = inBed
  ) {
    if (lastEnd > 0 && reel.startTs - lastEnd > SESSION_GAP_MS) reset()
    if (sessionStart == 0L) sessionStart = reel.startTs
    lastEnd = maxOf(lastEnd, reel.endTs)
    sessionMs += reel.dwellMs
    toneMs[tone] = (toneMs[tone] ?: 0L) + reel.dwellMs
    if (Labels.isRot(tone, ai)) rotMs += reel.dwellMs
    if (tone == "distress") distressReels += 1
    if (isLateNight(reel.startTs)) lateNightMs += reel.dwellMs

    val cfg = ServicePrefs.nudgeConfig(ctx)
    // Night minutes are the in-bed ones (lying, 21:00 to 06:00); the rest go to wind-down or day.
    val window = LyingWindows.windowOf(reel.startTs, cfg.bedtimeMin)
    if (window == LyingWindows.NIGHT) {
      if (inBed) lyingMs[window] = (lyingMs[window] ?: 0L) + reel.dwellMs
    } else if (lying) {
      lyingMs[window] = (lyingMs[window] ?: 0L) + reel.dwellMs
    }
    if (ServicePrefs.isPaused(ctx)) return
    // The daily video limit is the user's own number, so it works even with check-ins switched off.
    checkReelLimit(ctx, cfg, reel.endTs)
    checkScreenTime(ctx, cfg, reel.endTs)
    // Same video over both limits: at night and before bed the lying box goes first and brainrot
    // waits; by day the brainrot box goes first and the day note waits until it closes.
    if (LyingWindows.lyingFirst(window)) {
      checkLying(ctx, cfg, window, reel.endTs)
      checkDue(ctx, cfg, reel.endTs)
    } else {
      checkDue(ctx, cfg, reel.endTs)
      checkLying(ctx, cfg, window, reel.endTs)
    }
  }

  /**
   * The lying-down check-in for the window this video is in (LyingWindows), once this session's
   * lying-down minutes in that window reach its limit (cfg.thresholds: in_bed, winddown, lying_day;
   * 0 turns it off). Each window has its own switch in cfg.off.
   *  - Night: the box, once a night (this is the in-bed check-in; the notification is the fallback).
   *  - Wind-down: the same box, once an evening.
   *  - Day: a notification to sit up and stretch, once a session, within the daily cap.
   * A box waits while another box is on screen or closed less than 10 minutes ago (BoxGate), and is
   * tried again on the next video. The day note only waits while a box is on screen.
   */
  private fun checkLying(ctx: Context, cfg: ServicePrefs.NudgeConfig, window: String, now: Long) {
    val prefs = ServicePrefs.prefs(ctx)
    val limit = cfg.thresholds[window] ?: LyingWindows.DEFAULT_MIN[window] ?: IN_BED_DEFAULT_MIN
    val minutes = (lyingMs[window] ?: 0L) / 60_000.0
    val sentKeyPref = when (window) {
      LyingWindows.NIGHT -> KEY_IN_BED_NIGHT
      LyingWindows.WINDDOWN -> KEY_WINDDOWN_DAY
      else -> null
    }
    val store = NativeStore.get(ctx)
    val capReached = window == LyingWindows.DAY && limit > 0 && minutes >= limit &&
      capCount(store.nudgeCounts(DayKeys.of(now))) >= cfg.maxPerDay
    val outcome = LyingWindows.decide(
      window = window,
      minutes = minutes,
      limit = limit,
      enabled = cfg.enabled,
      switchedOff = window in cfg.off,
      sentThisSession = window in sentThisSession,
      now = now,
      sentKey = sentKeyPref?.let { prefs.getString(it, null) },
      capReached = capReached,
      boxCanOpen = BoxGate.canOpen(now),
      boxOnScreen = BoxGate.onScreen
    )
    when (outcome) {
      LyingWindows.Outcome.WAIT -> {
        if (cfg.enabled && limit > 0 && minutes >= limit && window !in sentThisSession && window !in cfg.off) {
          Diagnostics.log("lying $window waits at ${minutes.roundToInt()} min (box gate or daily cap)")
        }
        return
      }
      LyingWindows.Outcome.ALREADY_SENT -> {
        sentThisSession.add(window)
        return
      }
      LyingWindows.Outcome.FIRE -> Unit
    }
    // Claim the screen before anything is recorded, so a box that may not open stays due.
    if (LyingWindows.isBox(window) && !BoxGate.reserve(window, now)) return
    sentThisSession.add(window)
    val edit = prefs.edit().putLong(KEY_LAST_NUDGE, now)
    val once = LyingWindows.onceKey(window, now)
    if (sentKeyPref != null && once != null) edit.putString(sentKeyPref, once)
    store.logNudge(now, window, minutes)
    Diagnostics.log("nudge $window after ${minutes.roundToInt()} min lying down")
    val n = minutes.roundToInt()
    edit.apply()
    if (LyingWindows.isBox(window)) {
      val shown = LyingBox.show(ctx, window, n, limit.roundToInt(), onFailed = {
        BoxGate.release(window)
        post(ctx, window, n)
      })
      if (shown) {
        AccessibilityReaderModule.emitNudge(window, n)
        return
      }
      // No target app in front: the notification instead, and the screen stays free.
      BoxGate.release(window)
    }
    post(ctx, window, n)
  }

  /** Check-ins that count toward the daily cap (the brainrot box, distress and the video limit do not). */
  private fun capCount(counts: Map<String, Int>): Int =
    counts.filterKeys { it != "distress" && it != "brainrot" && !it.startsWith("reel_limit") }.values.sum()

  /**
   * The model labels a video a little after it was stored. Its minutes move to the new tone, so
   * brainrot found by the model counts toward the session's brainrot level too. Videos from an
   * earlier session are ignored.
   */
  @Synchronized
  fun onRelabel(
    ctx: Context,
    reel: FinishedReel,
    oldTone: String,
    newTone: String,
    oldAi: Boolean? = null,
    newAi: Boolean? = null
  ) {
    val oldRot = Labels.isRot(oldTone, oldAi)
    val newRot = Labels.isRot(newTone, newAi)
    if ((oldTone == newTone && oldRot == newRot) || sessionStart == 0L || reel.startTs < sessionStart) return
    toneMs[oldTone] = ((toneMs[oldTone] ?: 0L) - reel.dwellMs).coerceAtLeast(0L)
    toneMs[newTone] = (toneMs[newTone] ?: 0L) + reel.dwellMs
    if (oldRot && !newRot) rotMs = (rotMs - reel.dwellMs).coerceAtLeast(0L)
    if (newRot && !oldRot) rotMs += reel.dwellMs
    if (newTone == "distress") distressReels += 1
    if (oldTone == "distress") distressReels = (distressReels - 1).coerceAtLeast(0)
    if (ServicePrefs.isPaused(ctx)) return
    checkDue(ctx, ServicePrefs.nudgeConfig(ctx), System.currentTimeMillis())
  }

  /** Brainrot minutes in the current session, for the app's live level. */
  @Synchronized
  fun brainrotMinutes(): Double = rotMs / 60_000.0

  /**
   * The scrolling session right now, for the app's live brainrot level. A session is still open
   * when the last video ended less than SESSION_GAP_MS ago; otherwise everything reads zero.
   */
  @Synchronized
  fun sessionStatus(now: Long = System.currentTimeMillis()): Map<String, Any> {
    val open = lastEnd > 0 && now - lastEnd <= SESSION_GAP_MS
    return mapOf(
      "active" to open,
      "brainrotMinutes" to if (open) rotMs / 60_000.0 else 0.0,
      "sessionMinutes" to if (open) sessionMs / 60_000.0 else 0.0,
      "lastVideoAt" to lastEnd.toDouble()
    )
  }

  private fun checkDue(ctx: Context, cfg: ServicePrefs.NudgeConfig, now: Long) {
    if (!cfg.enabled) return
    // The brainrot box waits while another box is on screen or closed less than 10 minutes ago
    // (BoxGate); it is tried again on the next video, still once per session.
    val boxWaits = !BoxGate.canOpen(now)
    val due = ORDER.firstOrNull { type ->
      val threshold = cfg.thresholds[type] ?: 0.0
      val crossed = threshold > 0 && type !in cfg.off && type !in sentThisSession && value(type) >= threshold
      if (crossed && type == "brainrot" && boxWaits) Diagnostics.log("brainrot box waits for the box gate")
      crossed && !(type == "brainrot" && boxWaits)
    } ?: return

    val store = NativeStore.get(ctx)
    val today = DayKeys.of(now)
    val counts = store.nudgeCounts(today)
    if (due == "distress") {
      if ((counts["distress"] ?: 0) > 0) {
        sentThisSession.add(due)
        return
      }
    } else if (due != "brainrot") {
      // The brainrot box is the app's main check-in: once per session, whatever the daily cap.
      val sentToday = counts.filterKeys { it != "distress" && it != "brainrot" && !it.startsWith("reel_limit") }.values.sum()
      val last = ServicePrefs.prefs(ctx).getLong(KEY_LAST_NUDGE, 0L)
      if (sentToday >= cfg.maxPerDay) return
      if (now - last < cfg.cooldownMin * 60_000L) return
    }

    val minutes = if (due == "distress") 0.0 else value(due)
    sentThisSession.add(due)
    ServicePrefs.prefs(ctx).edit().putLong(KEY_LAST_NUDGE, now).apply()
    store.logNudge(now, due, minutes)
    Diagnostics.log("nudge $due after ${minutes.roundToInt()} min")
    val limit = cfg.thresholds["brainrot"]?.roundToInt() ?: 0
    if (due == "brainrot" && BoxGate.reserve("brainrot", now)) {
      val shown = BrainrotBox.show(ctx, minutes.roundToInt(), limit, onFailed = {
        BoxGate.release("brainrot")
        post(ctx, due, minutes.roundToInt())
      })
      if (shown) {
        AccessibilityReaderModule.emitNudge(due, minutes.roundToInt())
        return
      }
      BoxGate.release("brainrot")
    }
    post(ctx, due, minutes.roundToInt())
  }

  /** Once a day each: a heads-up at reelWarnPercent of the limit, and a note when it is reached. */
  private fun checkReelLimit(ctx: Context, cfg: ServicePrefs.NudgeConfig, now: Long) {
    val limit = cfg.reelDailyLimit
    if (limit <= 0 || "reel_limit" in cfg.off) return
    val store = NativeStore.get(ctx)
    val today = DayKeys.of(now)
    val count = store.reelCount(today)
    val sent = store.nudgeCounts(today)
    val warnAt = if (cfg.reelWarnPercent > 0) (limit * cfg.reelWarnPercent + 99) / 100 else Int.MAX_VALUE
    // Past the limit, one more note each time another half of it goes by (limit 50: at 75, 100...).
    val overStep = ((limit + 1) / 2).coerceAtLeast(1)
    val oversSent = sent["reel_limit_over"] ?: 0
    val type = when {
      count >= limit && (sent["reel_limit"] ?: 0) == 0 -> "reel_limit"
      count >= limit + (oversSent + 1) * overStep && (sent["reel_limit"] ?: 0) > 0 -> "reel_limit_over"
      count in warnAt until limit && (sent["reel_limit_near"] ?: 0) == 0 && (sent["reel_limit"] ?: 0) == 0 -> "reel_limit_near"
      else -> return
    }
    store.logNudge(now, type, count.toDouble())
    Diagnostics.log("nudge $type at $count of $limit videos")
    val (title, body) = when (type) {
      "reel_limit" -> "You reached your daily limit" to
        "$count videos today, and your limit is $limit. A good moment for something off-screen. Your plan has a few small ideas."
      "reel_limit_over" -> "$count videos today" to
        "That is ${count - limit} past your limit of $limit. Even a short walk resets your head."
      else -> "Almost at your limit" to "$count of your $limit videos today. Now is a good time to decide how many more."
    }
    notify(ctx, type, title, body, count)
  }

  private var lastScreenCheck = 0L

  /**
   * Today's screen time in the target apps (Android usage stats), checked at most every two
   * minutes: a heads-up at reelWarnPercent of the limit, a note at the limit, then one every
   * SCREEN_OVER_STEP_MIN over it.
   */
  private fun checkScreenTime(ctx: Context, cfg: ServicePrefs.NudgeConfig, now: Long) {
    val limit = cfg.screenTimeDailyLimit
    if (limit <= 0 || "screen_time" in cfg.off) return
    if (now - lastScreenCheck < SCREEN_CHECK_MS) return
    lastScreenCheck = now
    val today = DayKeys.of(now)
    val usage = try {
      UsageStatsCollector.screenTime(ctx, DayKeys.startOf(today), DayKeys.endOf(today))
    } catch (e: Exception) {
      Diagnostics.log("screen time check failed: ${e.message}")
      return
    }
    val minutes = usage.values.sumOf { it.minutes }.roundToInt()
    val store = NativeStore.get(ctx)
    val sent = store.nudgeCounts(today)
    val reached = (sent["screen_time"] ?: 0) > 0
    val oversSent = sent["screen_time_over"] ?: 0
    val warnAt = if (cfg.reelWarnPercent > 0) (limit * cfg.reelWarnPercent + 99) / 100 else Int.MAX_VALUE
    val type = when {
      minutes >= limit && !reached -> "screen_time"
      reached && minutes >= limit + (oversSent + 1) * SCREEN_OVER_STEP_MIN -> "screen_time_over"
      minutes in warnAt until limit && (sent["screen_time_near"] ?: 0) == 0 && !reached -> "screen_time_near"
      else -> return
    }
    store.logNudge(now, type, minutes.toDouble())
    Diagnostics.log("nudge $type at $minutes of $limit min")
    val (title, body) = when (type) {
      "screen_time" -> "${hm(minutes)} on short videos today" to
        "You reached your daily limit of ${hm(limit)}. Your plan has a few small things to do instead."
      "screen_time_over" -> "${hm(minutes)} today" to
        "That is ${hm(minutes - limit)} past your limit. A few minutes away from the screen helps your focus come back."
      else -> "Almost at your screen time limit" to
        "${hm(minutes)} of your ${hm(limit)} today. A good moment to decide how much more."
    }
    notify(ctx, type, title, body, minutes)
  }

  private fun hm(min: Int): String = when {
    min < 60 -> "$min min"
    min % 60 == 0 -> "${min / 60} h"
    else -> "${min / 60} h ${min % 60} min"
  }

  private const val SCREEN_CHECK_MS = 2 * 60_000L
  private const val SCREEN_OVER_STEP_MIN = 30

  @Synchronized
  fun reset() {
    sessionStart = 0L
    sessionMs = 0
    rotMs = 0
    lateNightMs = 0
    lyingMs.clear()
    distressReels = 0
    toneMs.clear()
    sentThisSession.clear()
  }

  /** Minutes for most types; for distress, the number of heavy videos. */
  private fun value(type: String): Double = when (type) {
    "distress" -> distressReels.toDouble()
    "long_session" -> sessionMs / 60_000.0
    "late_night" -> lateNightMs / 60_000.0
    "brainrot" -> rotMs / 60_000.0
    else -> (toneMs[type] ?: 0L) / 60_000.0
  }

  private fun isLateNight(ts: Long): Boolean {
    val h = Calendar.getInstance().apply { timeInMillis = ts }.get(Calendar.HOUR_OF_DAY)
    return h >= 23 || h < 5
  }

  /** No em dashes, exclamation marks or shaming words; the camel is the large icon. */
  private fun copy(type: String, n: Int): Pair<String, String> = when (type) {
    "brainrot" -> BrainrotBox.TITLE to BrainrotBox.body(n)
    "low_mood" -> "Checking in" to
      "A lot of what you watched in the last $n minutes felt heavy. Something lighter, or a few minutes outside, might help."
    "rage_bait" -> "Your feed is getting heated" to
      "$n minutes of drama and outrage so far. Your calm is worth protecting."
    "doom_news" -> "That is a lot of hard news" to
      "$n minutes of worrying news this session. It is okay to step away and come back later."
    "comparison" -> "Real life is not a highlight reel" to
      "$n minutes of flexing and body comparison videos. You are doing better than your feed suggests."
    "distress" -> "We are here for you" to
      "Some videos you watched touched on very heavy topics. If you are having a hard time, talking to someone you trust can really help."
    "late_night" -> "It is getting late" to
      "$n minutes of videos after 23:00. Putting the phone down now makes tomorrow easier."
    // The paper's ratio, worded as approximate and as a link it found, not a promise.
    // The night and wind-down notes are the fallback when their box cannot open.
    "in_bed" -> LyingBox.title(LyingWindows.NIGHT) to
      "About $n minutes of videos lying down tonight. In a study, every 10 minutes of phone use in bed went with about 9 more minutes awake that night."
    "winddown" -> LyingBox.title(LyingWindows.WINDDOWN) to
      "About $n minutes of videos lying down, and your usual bedtime is in under an hour. A few calm minutes can help you settle."
    // Day: a posture break only, no sleep claim and no study.
    "lying_day" -> LYING_DAY_TITLE to
      "Suki here. About $n minutes of videos lying down in this session. A short stretch sitting up makes a nice change."
    else -> "$n minutes of scrolling" to
      "A good moment to stretch or drink some water. Your streak counts small steps like that."
  }

  private fun post(ctx: Context, type: String, minutes: Int) {
    val (title, body) = copy(type, minutes)
    notify(ctx, type, title, body, minutes)
  }

  private fun notify(ctx: Context, type: String, title: String, body: String, value: Int) {
    val manager = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Scrolling check-ins", NotificationManager.IMPORTANCE_DEFAULT).apply {
          description = "Gentle nudges when your feed turns heavy, heated or endless"
        }
      )
    }
    // Suki checks in while the user scrolls, with two answers: a break (home screen) or keep going.
    val notificationId = NOTIFICATION_BASE + type.hashCode().mod(1000)
    val notification = Suki.builder(ctx, CHANNEL_ID, title, body)
      // Opens Suki's break hub, where she picks a short break for this moment.
      // The day lying note opens Stretch directly; the others the break hub.
      .addAction(
        if (type == LyingWindows.DAY) stretchAction(ctx, notificationId)
        else Suki.breakAction(ctx, "Take a break", notificationId)
      )
      .addAction(Suki.action(ctx, "Keep going", SukiActionReceiver.ACTION_OK, notificationId))
      .build()
    try {
      manager.notify(notificationId, notification)
    } catch (_: SecurityException) {
      // Notifications not allowed.
    }
    AccessibilityReaderModule.emitNudge(type, value)
  }

  private const val NOTIFICATION_BASE = 7300
  const val LYING_DAY_TITLE = "Time to sit up and stretch?"

  /** Debug (EvalReceiver, adb only): the day note as it would go out, without logging or guards. */
  fun debugLyingDay(ctx: Context, minutes: Int) = post(ctx, LyingWindows.DAY, minutes)

  /**
   * "Take a break" on the day lying note opens Stretch directly (sukoon://break/stretch), or the
   * break hub (sukoon://breaks) when nothing in the app takes that link.
   */
  private fun stretchAction(ctx: Context, notificationId: Int): NotificationCompat.Action {
    val direct = Intent(Intent.ACTION_VIEW, Uri.parse("sukoon://break/stretch?trigger=notification"))
      .setPackage(ctx.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    if (direct.resolveActivity(ctx.packageManager) == null) {
      Diagnostics.log("lying_day: stretch link not handled, using the break hub")
      return Suki.breakAction(ctx, "Take a break", notificationId)
    }
    val pending = PendingIntent.getActivity(
      ctx,
      ("stretch" + notificationId).hashCode(),
      direct,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    return NotificationCompat.Action.Builder(R.drawable.ic_stat_sukoon, "Take a break", pending).build()
  }
}
