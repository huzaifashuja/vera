package expo.modules.accessibilityreader

import android.content.Context

/** Builds the per-day DailyAggregate maps the JS side reads (see AccessibilityReader.types.ts). */
object Aggregates {
  fun daily(ctx: Context, fromDay: String, toDay: String): List<Map<String, Any?>> {
    val store = NativeStore.get(ctx)
    val today = DayKeys.of(System.currentTimeMillis())
    val hasUsage = UsageStatsCollector.hasAccess(ctx)

    return DayKeys.range(fromDay, toDay).map { day ->
      val screen = when {
        day > today -> emptyMap()
        day < today -> store.cachedScreenTime(day) ?: if (hasUsage) {
          UsageStatsCollector.screenTime(ctx, DayKeys.startOf(day), DayKeys.endOf(day))
            .also { store.cacheScreenTime(day, it) }
        } else {
          emptyMap()
        }
        else -> if (hasUsage) {
          UsageStatsCollector.screenTime(ctx, DayKeys.startOf(day), DayKeys.endOf(day))
        } else {
          emptyMap()
        }
      }
      val categories = store.categoryMinutes(day)

      mapOf(
        "day" to day,
        "categoryMinutes" to categories.associate { (cat, min, _) -> cat to round1(min) },
        "screenTime" to screen.mapValues { (_, t) ->
          mapOf(
            "minutes" to round1(t.minutes),
            "opens" to t.opens,
            "lateNightMinutes" to round1(t.lateNightMinutes)
          )
        },
        "toneMinutes" to store.toneMinutes(day).mapValues { (_, m) -> round1(m) },
        "nudges" to store.nudgeCounts(day),
        // ai_generated and glance: minutes and videos; model: videos the model refined.
        "flags" to store.flagTotals(day).mapValues { (_, v) -> mapOf("minutes" to round1(v.first), "reels" to v.second) },
        "totalTargetMinutes" to round1(screen.values.sumOf { it.minutes }),
        "reels" to categories.sumOf { it.third }
      )
    }
  }

  private fun round1(v: Double) = Math.round(v * 10) / 10.0
}
