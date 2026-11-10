package expo.modules.accessibilityreader

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/** Local-time day keys (YYYY-MM-DD), matching the JS side. */
object DayKeys {
  private fun fmt() = SimpleDateFormat("yyyy-MM-dd", Locale.US)

  fun of(ms: Long): String = fmt().format(ms)

  /** Local midnight of [day]. */
  fun startOf(day: String): Long {
    val cal = Calendar.getInstance()
    cal.time = fmt().parse(day) ?: throw IllegalArgumentException("Bad day $day")
    cal.set(Calendar.HOUR_OF_DAY, 0)
    cal.set(Calendar.MINUTE, 0)
    cal.set(Calendar.SECOND, 0)
    cal.set(Calendar.MILLISECOND, 0)
    return cal.timeInMillis
  }

  /** Next local midnight (handles DST days that are not 24h). */
  fun endOf(day: String): Long {
    val cal = Calendar.getInstance()
    cal.timeInMillis = startOf(day)
    cal.add(Calendar.DAY_OF_MONTH, 1)
    return cal.timeInMillis
  }

  fun range(fromDay: String, toDay: String, maxDays: Int = 62): List<String> {
    val out = ArrayList<String>()
    var t = startOf(fromDay)
    val end = startOf(toDay)
    while (t <= end && out.size < maxDays) {
      val d = of(t)
      out.add(d)
      t = endOf(d)
    }
    return out
  }
}
