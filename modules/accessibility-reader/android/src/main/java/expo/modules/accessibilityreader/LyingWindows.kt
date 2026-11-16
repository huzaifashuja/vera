package expo.modules.accessibilityreader

import java.util.Calendar

/**
 * Scrolling lying down, any videos whatever the content. Separate from brainrot: its own counters,
 * limits, switches and box. Which check-in applies depends on the time of day:
 *
 *  - Night (21:00 to 06:00, InBed): a box over the feed, once a night. Limit `in_bed` (default 10,
 *    Kheirinejad and others 2022: every 10 min of phone use in bed went with about 9 min more awake).
 *  - Wind-down: the hour before the user's usual bedtime, only when that hour starts in the day,
 *    before 21:00. The same box, once an evening. Limit `winddown` (default 15, a product rule).
 *  - Day: any other time. A Suki notification to sit up and stretch, once a session, counted in the
 *    daily cap. Limit `lying_day` (default 30, a product rule).
 *
 * The usual bedtime comes from JS (Health Connect average, else the setup answer) as minutes after
 * midnight; without one there is no wind-down window. Pure functions, unit tested.
 */
object LyingWindows {
  /** The window names double as nudge types, threshold keys and switch keys in NudgeConfig.off. */
  const val NIGHT = "in_bed"
  const val WINDDOWN = "winddown"
  const val DAY = "lying_day"
  val ALL = listOf(NIGHT, WINDDOWN, DAY)

  val DEFAULT_MIN = mapOf(NIGHT to 10.0, WINDDOWN to 15.0, DAY to 30.0)

  /** Two boxes (brainrot and lying down) are never shown within this long of each other. */
  const val BOX_GAP_MS = 10 * 60_000L

  private const val DAY_MIN = 24 * 60
  private const val WINDDOWN_LEN_MIN = 60

  /**
   * The split the service makes for every countable video: [lying] holds at any hour; in bed is
   * lying at night only, and only that goes to the stored "in_bed" daily flag.
   */
  fun inBed(lying: Boolean, startMs: Long): Boolean = lying && InBed.isBedtime(startMs)

  /**
   * Start of the wind-down hour in minutes after midnight, or null when there is none: no bedtime,
   * or the hour would start in the night (at 21:00 or later, or before 06:00).
   */
  fun winddownStart(bedtimeMin: Int?): Int? {
    if (bedtimeMin == null || bedtimeMin < 0 || bedtimeMin >= DAY_MIN) return null
    val start = bedtimeMin - WINDDOWN_LEN_MIN
    if (start < InBed.BED_UNTIL_HOUR * 60 || start >= InBed.BED_FROM_HOUR * 60) return null
    return start
  }

  /** The window for a minute of the day (0 to 1439). */
  fun windowAt(minuteOfDay: Int, bedtimeMin: Int?): String {
    if (InBed.isBedtimeHour(minuteOfDay / 60)) return NIGHT
    val start = winddownStart(bedtimeMin)
    if (start != null && minuteOfDay >= start && minuteOfDay < start + WINDDOWN_LEN_MIN) return WINDDOWN
    return DAY
  }

  fun windowOf(ms: Long, bedtimeMin: Int?): String {
    val c = Calendar.getInstance().apply { timeInMillis = ms }
    return windowAt(c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE), bedtimeMin)
  }

  /** The key for "once per": the night (InBed.nightOf), the evening (the day), or the session. */
  fun onceKey(window: String, ms: Long): String? = when (window) {
    NIGHT -> InBed.nightOf(ms)
    WINDDOWN -> DayKeys.of(ms)
    else -> null
  }

  fun isBox(window: String): Boolean = window == NIGHT || window == WINDDOWN

  /**
   * On one video that crosses both limits, which check goes first: at night and in wind-down the
   * lying-down box wins and brainrot waits (BoxGate); by day the brainrot box shows and the day
   * note waits until it closes.
   */
  fun lyingFirst(window: String): Boolean = isBox(window)

  enum class Outcome {
    /** Nothing yet: under the limit, switched off, or a box waiting for the gap (tried again on the next video). */
    WAIT,
    /** Already sent this night or evening: mark it done for the session and stay quiet. */
    ALREADY_SENT,
    /** Send it now. */
    FIRE
  }

  /**
   * Whether the check-in for [window] is due. [minutes] are this session's lying-down minutes inside
   * that window. [sentKey] is the night or evening it was last sent; [capReached] applies to the
   * day note only. [boxCanOpen]: BoxGate lets a box open now (none on screen, none closed in the
   * last 10 minutes). [boxOnScreen]: a box is up, so the day note waits too.
   */
  fun decide(
    window: String,
    minutes: Double,
    limit: Double,
    enabled: Boolean,
    switchedOff: Boolean,
    sentThisSession: Boolean,
    now: Long,
    sentKey: String?,
    capReached: Boolean,
    boxCanOpen: Boolean,
    boxOnScreen: Boolean
  ): Outcome {
    if (!enabled || switchedOff || sentThisSession) return Outcome.WAIT
    if (limit <= 0 || minutes < limit) return Outcome.WAIT
    val key = onceKey(window, now)
    if (key != null && key == sentKey) return Outcome.ALREADY_SENT
    if (window == DAY && (capReached || boxOnScreen)) return Outcome.WAIT
    if (isBox(window) && !boxCanOpen) return Outcome.WAIT
    return Outcome.FIRE
  }
}
