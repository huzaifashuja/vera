package expo.modules.accessibilityreader

import android.content.Context
import android.content.SharedPreferences

/** Settings shared between the JS module, the notification receiver and the service. */
object ServicePrefs {
  const val NAME = "sukoon_prefs"
  const val KEY_PAUSED = "paused"
  private const val ENABLED_PREFIX = "enabled_"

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

  /**
   * Classifier settings, pushed from JS (values come from the single .env via app.config.ts).
   * mode: auto (phone model if ready, else computer if a URL is set, else rules) | device | computer | rules
   */
  data class ClassifierConfig(
    val mode: String,
    val computerUrl: String,
    val computerModel: String,
    val computerSendFrames: Boolean
  )

  fun classifierConfig(ctx: Context): ClassifierConfig {
    val p = prefs(ctx)
    return ClassifierConfig(
      mode = p.getString("classifier_mode", "auto") ?: "auto",
      computerUrl = p.getString("computer_url", "") ?: "",
      computerModel = p.getString("computer_model", "gemma3:4b") ?: "gemma3:4b",
      computerSendFrames = p.getBoolean("computer_send_frames", true)
    )
  }

  fun setClassifierConfig(ctx: Context, values: Map<String, Any?>) {
    val e = prefs(ctx).edit()
    (values["classifierMode"] as? String)?.let { e.putString("classifier_mode", it) }
    (values["computerUrl"] as? String)?.let { e.putString("computer_url", it) }
    (values["computerModel"] as? String)?.let { e.putString("computer_model", it) }
    (values["computerSendFrames"] as? Boolean)?.let { e.putBoolean("computer_send_frames", it) }
    // Triage (see Triage.kt): what is worth sending to the slow on-device model.
    (values["watchMinSeconds"] as? Number)?.let { e.putLong("watch_min_ms", (it.toDouble() * 1000).toLong()) }
    (values["modelMinSeconds"] as? Number)?.let { e.putLong("model_min_ms", (it.toDouble() * 1000).toLong()) }
    (values["modelQueueMax"] as? Number)?.let { e.putInt("model_queue_max", it.toInt()) }
    (values["modelFrames"] as? Number)?.let { e.putInt("model_frames", it.toInt()) }
    (values["modelFile"] as? String)?.let { if (it.isNotBlank()) e.putString("model_file", it) }
    (values["modelVision"] as? Boolean)?.let { e.putBoolean("model_vision", it) }
    (values["modelMinRamGb"] as? Number)?.let { e.putFloat("model_min_ram_gb", it.toFloat()) }
    (values["modelBackend"] as? String)?.let { e.putString("model_backend", if (it == "gpu") "gpu" else "cpu") }
    (values["modelUrl"] as? String)?.let { e.putString("model_url", it) }
    (values["gemmaDownloadToken"] as? String)?.let { e.putString("gemma_download_token", it) }
    (values["smolvlmLmUrl"] as? String)?.let { e.putString("smolvlm_lm_url", it) }
    (values["smolvlmMmprojUrl"] as? String)?.let { e.putString("smolvlm_mmproj_url", it) }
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
    val screenTimeDailyLimit: Int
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
    "in_bed" to 10.0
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
      screenTimeDailyLimit = p.getInt("screen_time_daily_limit", 0)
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
    (values["nudgesOff"] as? List<*>)?.let { list -> e.putStringSet("nudges_off", list.filterIsInstance<String>().toSet()) }
    e.apply()
  }

  fun isPaused(ctx: Context): Boolean = prefs(ctx).getBoolean(KEY_PAUSED, false)

  fun setPaused(ctx: Context, paused: Boolean) {
    prefs(ctx).edit().putBoolean(KEY_PAUSED, paused).apply()
  }
}
