package expo.modules.accessibilityreader

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Build
import android.os.Process

/** Per-app foreground minutes, opens and late-night minutes from Android's usage events. */
object UsageStatsCollector {

  data class AppTime(var minutes: Double = 0.0, var opens: Int = 0, var lateNightMinutes: Double = 0.0)

  fun hasAccess(ctx: Context): Boolean {
    val ops = ctx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
    } else {
      @Suppress("DEPRECATION")
      ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  /**
   * Screen time for the target apps within [dayStart, dayEnd). Foreground intervals are
   * rebuilt from resume/pause events; a pause followed by a resume of the same app
   * (activity change inside the app) does not split the interval.
   */
  fun screenTime(ctx: Context, dayStart: Long, dayEnd: Long): Map<String, AppTime> {
    val result = HashMap<String, AppTime>()
    if (!hasAccess(ctx)) return result
    val usm = ctx.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val end = minOf(dayEnd, System.currentTimeMillis())
    if (end <= dayStart) return result

    val events = usm.queryEvents(dayStart, end)
    val ev = UsageEvents.Event()
    var current: String? = null
    var currentStart = 0L
    var pendingPauseAt: Long? = null

    fun close(at: Long) {
      val pkg = current ?: return
      val app = ServicePrefs.APP_BY_PACKAGE[pkg]
      if (app != null && at > currentStart) {
        val t = result.getOrPut(app) { AppTime() }
        t.minutes += (at - currentStart) / 60_000.0
        t.lateNightMinutes += lateNightOverlap(currentStart, at, dayStart) / 60_000.0
      }
      current = null
      pendingPauseAt = null
    }

    while (events.hasNextEvent()) {
      events.getNextEvent(ev)
      val t = ev.timeStamp
      when (ev.eventType) {
        RESUMED -> {
          val pkg = ev.packageName
          if (current == pkg) {
            pendingPauseAt = null
          } else {
            close(pendingPauseAt ?: t)
            current = pkg
            currentStart = t
            ServicePrefs.APP_BY_PACKAGE[pkg]?.let { result.getOrPut(it) { AppTime() }.opens += 1 }
          }
        }
        PAUSED -> if (ev.packageName == current) pendingPauseAt = t
        SCREEN_NON_INTERACTIVE, KEYGUARD_SHOWN -> close(pendingPauseAt ?: t)
      }
    }
    close(pendingPauseAt ?: end)
    return result
  }

  /**
   * Whole-phone screen time in minutes within [dayStart, dayEnd): foreground time of every app,
   * rebuilt the same way as [screenTime]. The home screen, the system UI and Sukoon itself are left
   * out. Null without usage access.
   */
  fun deviceScreenMinutes(ctx: Context, dayStart: Long, dayEnd: Long): Double? {
    if (!hasAccess(ctx)) return null
    val usm = ctx.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val end = minOf(dayEnd, System.currentTimeMillis())
    if (end <= dayStart) return 0.0
    val skip = homePackages(ctx) + setOf("com.android.systemui", ctx.packageName)

    val events = usm.queryEvents(dayStart, end)
    val ev = UsageEvents.Event()
    var current: String? = null
    var currentStart = 0L
    var pendingPauseAt: Long? = null
    var total = 0L

    fun close(at: Long) {
      val pkg = current ?: return
      if (pkg !in skip && at > currentStart) total += at - currentStart
      current = null
      pendingPauseAt = null
    }

    while (events.hasNextEvent()) {
      events.getNextEvent(ev)
      val t = ev.timeStamp
      when (ev.eventType) {
        RESUMED -> {
          val pkg = ev.packageName
          if (current == pkg) {
            pendingPauseAt = null
          } else {
            close(pendingPauseAt ?: t)
            current = pkg
            currentStart = t
          }
        }
        PAUSED -> if (ev.packageName == current) pendingPauseAt = t
        SCREEN_NON_INTERACTIVE, KEYGUARD_SHOWN -> close(pendingPauseAt ?: t)
      }
    }
    close(pendingPauseAt ?: end)
    return total / 60_000.0
  }

  /** Every installed home screen (launcher), so time on the home screen is not counted. */
  private fun homePackages(ctx: Context): Set<String> = try {
    val home = android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_HOME)
    @Suppress("DEPRECATION")
    ctx.packageManager.queryIntentActivities(home, 0).map { it.activityInfo.packageName }.toSet()
  } catch (_: Exception) {
    emptySet()
  }

  /** Overlap of [s, e) with 00:00-05:00 and 23:00-24:00 of the day starting at dayStart. */
  private fun lateNightOverlap(s: Long, e: Long, dayStart: Long): Long {
    val hour = 3_600_000L
    return overlap(s, e, dayStart, dayStart + 5 * hour) +
      overlap(s, e, dayStart + 23 * hour, dayStart + 24 * hour)
  }

  private fun overlap(s: Long, e: Long, ws: Long, we: Long) = maxOf(0L, minOf(e, we) - maxOf(s, ws))

  private const val RESUMED = 1 // UsageEvents.Event.ACTIVITY_RESUMED / MOVE_TO_FOREGROUND
  private const val PAUSED = 2 // ACTIVITY_PAUSED / MOVE_TO_BACKGROUND
  private const val SCREEN_NON_INTERACTIVE = 16
  private const val KEYGUARD_SHOWN = 17
}
