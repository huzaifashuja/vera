package expo.modules.accessibilityreader

import android.content.Context
import android.content.SharedPreferences

/** Settings shared between the JS module, the notification receiver and the service. */
object ServicePrefs {
  const val NAME = "sukoon_prefs"
  const val KEY_PAUSED = "paused"
  private const val ENABLED_PREFIX = "enabled_"
  private const val KEY_BEDTIME_MIN = "bedtime_min"

  val APPS = listOf("instagram", "youtube", "tiktok")

  val APP_BY_PACKAGE = mapOf(
    "com.zhiliaoapp.musically" to "tiktok",
    "com.zhiliaoapp.musically.go" to "tiktok", // TikTok Lite
    "com.instagram.android" to "instagram",
    "com.instagram.lite" to "instagram", // Instagram Lite
    "com.google.android.youtube" to "youtube"
  )

  fun prefs(ctx: Context): SharedPreferences =
    ctx.applicationContext.getSharedPreferences(NAME, Context.MODE_PRIVATE)

  fun enabledKey(app: String) = "$ENABLED_PREFIX$app"

  fun isAppEnabled(ctx: Context, app: String): Boolean =
    prefs(ctx).getBoolean(enabledKey(app), true)

  fun setAppEnabled(ctx: Context, app: String, enabled: Boolean) {
    prefs(ctx).edit().putBoolean(enabledKey(app), enabled).apply()
  }

  /** Classifier settings, pushed from JS (values come from the single .env via app.config.ts). */
  fun setClassifierConfig(ctx: Context, values: Map<String, Any?>) {
    val e = prefs(ctx).edit()
    // Triage (see Triage.kt): what is worth sending to the slow on-device model.
    (values["watchMinSeconds"] as? Number)?.let { e.putLong("watch_min_ms", (it.toDouble() * 1000).toLong()) }
    (values["modelMinSeconds"] as? Number)?.let { e.putLong("model_min_ms", (it.toDouble() * 1000).toLong()) }
    (values["modelQueueMax"] as? Number)?.let { e.putInt("model_queue_max", it.toInt()) }
    (values["modelFrames"] as? Number)?.let { e.putInt("model_frames", it.toInt()) }
    // Development only: the dev computer's model server (npm run model:serve).
    (values["modelUrl"] as? String)?.let { e.putString("model_url", it) }
    // Download links come from the model-url edge function (ModelManager). Older builds stored a
    // download token, private links and settings for models the app no longer uses: clear them.
    e.remove("gemma_download_token").remove("smolvlm_lm_url").remove("smolvlm_mmproj_url")
      .remove("model_file").remove("model_vision").remove("model_min_ram_gb").remove("model_backend")
      .remove("classifier_mode").remove("computer_url").remove("computer_model").remove("computer_send_frames")
    (values["cloudUrl"] as? String)?.let { e.putString("cloud_url", it) }
    (values["cloudAnonKey"] as? String)?.let { e.putString("cloud_anon_key", it) }
    // The signed-in user's short-lived access token, so model-url can be asked while JS is away.
    (values["cloudAccessToken"] as? String)?.let { e.putString("cloud_access_token", it) }
    (values["smolvlmLmSha256"] as? String)?.let { e.putString("smolvlm_lm_sha256", it) }
    (values["smolvlmMmprojSha256"] as? String)?.let { e.putString("smolvlm_mmproj_sha256", it) }
    (values["smolvlmThreads"] as? Number)?.let { e.putInt("smolvlm_threads", it.toInt()) }
    (values["smolvlmQuestions"] as? String)?.let { e.putString("smolvlm_questions", if (it == "six") "six" else "two") }
    (values["smolvlmBrainrotThreshold"] as? Number)?.let { e.putFloat("smolvlm_brainrot_threshold", it.toFloat().coerceIn(0.05f, 0.95f)) }
    (values["smolvlmAiThreshold"] as? Number)?.let { e.putFloat("smolvlm_ai_threshold", it.toFloat().coerceIn(0.05f, 0.95f)) }
    e.apply()
  }

  /**
   * Scrolling nudges. Minutes are per scrolling session (a session ends after a 10 minute gap).
   * Defaults live in .env (NUDGE_*), pushed from JS with setConfig; types can be switched off in Settings.
   */
  data class NudgeConfig(
    val enabled: Boolean,
    val maxPerDay: Int,
    val cooldownMin: Int,
    /** type -> minutes in one session before the nudge. 0 turns the type off. */
    val thresholds: Map<String, Double>,
    val off: Set<String>,
    /** Videos per day (reels, shorts, TikToks together). 0 turns the limit off. */
    val reelDailyLimit: Int,
    /** Percent of the limit for the early heads-up. 0 turns the heads-up off. */
    val reelWarnPercent: Int,
    /** Minutes per day across the target apps. 0 turns the limit off. */
    val screenTimeDailyLimit: Int,
    /**
     * The usual bedtime in minutes after midnight, from JS (Health Connect average, else the setup
     * answer), for the wind-down window (LyingWindows). Null: unknown, no wind-down window.
     */
    val bedtimeMin: Int? = null
  )

  val NUDGE_DEFAULTS = linkedMapOf(
    // 10: Chiossi et al. (CHI 2023), 10 minutes of short videos lowered memory for planned tasks (BrainrotBox).
    "brainrot" to 10.0,
    "low_mood" to 5.0,
    "rage_bait" to 5.0,
    "doom_news" to 5.0,
    "comparison" to 5.0,
    "distress" to 2.0, // videos, not minutes: one gentle check-in after two heavy videos
    "long_session" to 15.0,
    "late_night" to 5.0,
    // 10: Kheirinejad et al. 2022, every 10 min of phone use in bed went with about 9 min more awake.
    "in_bed" to 10.0,
    // Lying down before the usual bedtime and in the day (LyingWindows): product rules, no study.
    "winddown" to 15.0,
    "lying_day" to 30.0
  )

  fun nudgeConfig(ctx: Context): NudgeConfig {
    val p = prefs(ctx)
    return NudgeConfig(
      enabled = p.getBoolean("nudges_enabled", true),
      maxPerDay = p.getInt("nudge_max_per_day", 3),
      cooldownMin = p.getInt("nudge_cooldown_min", 20),
      thresholds = NUDGE_DEFAULTS.mapValues { (type, def) -> p.getFloat("nudge_min_$type", def.toFloat()).toDouble() },
      off = p.getStringSet("nudges_off", emptySet())?.toSet() ?: emptySet(),
      reelDailyLimit = p.getInt("reel_daily_limit", 0),
      reelWarnPercent = p.getInt("reel_warn_percent", 80),
      screenTimeDailyLimit = p.getInt("screen_time_daily_limit", 0),
      bedtimeMin = p.getInt(KEY_BEDTIME_MIN, -1).takeIf { it in 0 until 24 * 60 }
    )
  }

  fun setNudgeConfig(ctx: Context, values: Map<String, Any?>) {
    val e = prefs(ctx).edit()
    (values["nudgesEnabled"] as? Boolean)?.let { e.putBoolean("nudges_enabled", it) }
    (values["nudgeMaxPerDay"] as? Number)?.let { e.putInt("nudge_max_per_day", it.toInt()) }
    (values["nudgeCooldownMin"] as? Number)?.let { e.putInt("nudge_cooldown_min", it.toInt()) }
    (values["nudgeThresholds"] as? Map<*, *>)?.forEach { (k, v) ->
      if (k is String && k in NUDGE_DEFAULTS && v is Number) e.putFloat("nudge_min_$k", v.toFloat())
    }
    (values["reelDailyLimit"] as? Number)?.let { e.putInt("reel_daily_limit", it.toInt().coerceAtLeast(0)) }
    (values["reelWarnPercent"] as? Number)?.let { e.putInt("reel_warn_percent", it.toInt().coerceIn(0, 99)) }
    (values["screenTimeDailyLimit"] as? Number)?.let { e.putInt("screen_time_daily_limit", it.toInt().coerceAtLeast(0)) }
    // -1 (or anything out of range) clears it: no wind-down window. Stays on the phone.
    (values["bedtimeMin"] as? Number)?.let {
      val m = it.toInt()
      if (m in 0 until 24 * 60) e.putInt(KEY_BEDTIME_MIN, m) else e.remove(KEY_BEDTIME_MIN)
    }
    (values["nudgesOff"] as? List<*>)?.let { list -> e.putStringSet("nudges_off", list.filterIsInstance<String>().toSet()) }
    // Opt-in daily verse (src/faith in JS): an on/off flag and the line for the brainrot box.
    (values["faithVerse"] as? Boolean)?.let { e.putBoolean("faith_verse", it) }
    (values["faithVerseLine"] as? String)?.let { e.putString("faith_verse_line", it.take(600)) }
    e.apply()
  }

  /** The verse line for the brainrot box, or null when the user has not chosen verses. */
  fun faithVerseLine(ctx: Context): String? {
    val p = prefs(ctx)
    if (!p.getBoolean("faith_verse", false)) return null
    return p.getString("faith_verse_line", null)?.takeIf { it.isNotBlank() }
  }

  fun isPaused(ctx: Context): Boolean = prefs(ctx).getBoolean(KEY_PAUSED, false)

  fun setPaused(ctx: Context, paused: Boolean) {
    prefs(ctx).edit().putBoolean(KEY_PAUSED, paused).apply()
  }
}
