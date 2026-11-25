package expo.modules.accessibilityreader

import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import android.text.TextUtils
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.lang.ref.WeakReference

class AccessibilityReaderModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("React context is gone")

  override fun definition() = ModuleDefinition {
    Name("AccessibilityReader")

    Events(CONTENT_EVENT, MODEL_PROGRESS_EVENT, NUDGE_EVENT, EVAL_EVENT)

    OnCreate {
      moduleRef = WeakReference(this@AccessibilityReaderModule)
      NanoModel.listener = { status ->
        try {
          moduleRef?.get()?.sendEvent(MODEL_PROGRESS_EVENT, status)
        } catch (_: Exception) {
        }
      }
    }

    OnDestroy {
      if (moduleRef?.get() === this@AccessibilityReaderModule) {
        moduleRef = null
        NanoModel.listener = null
      }
    }

    // Gemini Nano only runs while Vera is in front: the videos captured meanwhile go now.
    OnActivityEntersForeground {
      AppVisibility.visible = true
      AccessibilityReaderService.running?.get()?.onVeraInFront()
    }

    OnActivityEntersBackground {
      AppVisibility.visible = false
    }

    // ---- screen time and aggregates ----

    AsyncFunction("hasUsageAccess") {
      UsageStatsCollector.hasAccess(context)
    }

    Function("openUsageAccessSettings") {
      startSettings(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
      null
    }

    AsyncFunction("getDailyAggregates") { fromDay: String, toDay: String ->
      Aggregates.daily(context, fromDay, toDay)
    }

    // Whole-phone screen time for one local day, in minutes. Null without usage access.
    // The open scrolling session: brainrot and total minutes so far (WellbeingWatch).
    AsyncFunction("getSessionStatus") { WellbeingWatch.sessionStatus() }

    // The phone's ringer: the verse recitation starts paused when the phone is on silent or vibrate.
    AsyncFunction("getRingerMode") {
      when ((context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager)?.ringerMode) {
        AudioManager.RINGER_MODE_SILENT -> "silent"
        AudioManager.RINGER_MODE_VIBRATE -> "vibrate"
        AudioManager.RINGER_MODE_NORMAL -> "normal"
        else -> "unknown"
      }
    }

    AsyncFunction("getDeviceScreenTime") { day: String ->
      UsageStatsCollector.deviceScreenMinutes(context, DayKeys.startOf(day), DayKeys.endOf(day))
    }

    // ---- on-device model: Gemini Nano, owned by AICore (NanoModel) ----

    AsyncFunction("getPackStatus") { _: String ->
      NanoModel.refresh(context)
    }

    // Lumi's private replies: Gemini Nano on the phone only (NanoChat). Rejects when Nano cannot run.
    AsyncFunction("nanoGenerate") Coroutine { prompt: String, maxTokens: Int ->
      NanoChat.generate(context, prompt, maxTokens)
    }

    AsyncFunction("nanoAvailable") {
      NanoModel.refresh(context)["state"] == "ready"
    }

    // AICore decides the network; the Wi-Fi flag is kept for the old call shape.
    AsyncFunction("downloadPack") { _: String, _: Boolean ->
      NanoModel.download(context)
    }

    // AICore shares Nano with other apps, so Vera can neither pause nor delete it.
    AsyncFunction("pausePack") { _: String -> null }

    AsyncFunction("deletePack") { _: String -> null }

    AsyncFunction("getClassifier") {
      Classifiers.selected(context)
    }

    AsyncFunction("setClassifier") { id: String ->
      Classifiers.setSelected(context, id)
    }

    // ---- evals (temporary) ----

    AsyncFunction("getEvalRows") { limit: Int ->
      EvalLog.rows(context, limit)
    }

    AsyncFunction("getEvalPending") {
      Triage.inFlightIds().size
    }

    AsyncFunction("clearEvals") {
      EvalLog.clear(context)
    }

    AsyncFunction("setConfig") { values: Map<String, Any?> ->
      ServicePrefs.setClassifierConfig(context, values)
      ServicePrefs.setNudgeConfig(context, values)
    }

    AsyncFunction("getNudges") { sinceMs: Double ->
      NativeStore.get(context).nudges(sinceMs.toLong())
    }

    AsyncFunction("deleteModel") { null }

    // ---- streak notifications ----

    AsyncFunction("scheduleStreakNotifications") { items: List<Map<String, Any?>> ->
      StreakNotifier.schedule(
        context,
        items.map {
          StreakNotifier.Item(
            id = it["id"] as String,
            atMs = (it["atMs"] as Number).toLong(),
            title = it["title"] as String,
            body = it["body"] as String,
            mood = (it["mascotMood"] as? String) ?: "calm"
          )
        }
      )
    }

    AsyncFunction("cancelStreakNotifications") {
      StreakNotifier.cancelAll(context)
    }

    AsyncFunction("isServiceEnabled") {
      isAccessibilityServiceEnabled()
    }

    Function("openAccessibilitySettings") {
      startSettings(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
      null
    }

    AsyncFunction("getAppSettings") {
      mapOf(
        "paused" to ServicePrefs.isPaused(context),
        "apps" to ServicePrefs.APPS.associateWith { ServicePrefs.isAppEnabled(context, it) }
      )
    }

    AsyncFunction("setAppEnabled") { app: String, enabled: Boolean ->
      require(app in ServicePrefs.APPS) { "Unknown app $app" }
      ServicePrefs.setAppEnabled(context, app, enabled)
    }

    AsyncFunction("setPaused") { paused: Boolean ->
      ServicePrefs.setPaused(context, paused)
    }

    AsyncFunction("getItems") { sinceMs: Double, limit: Int ->
      NativeStore.get(context).items(sinceMs.toLong(), limit)
    }

    AsyncFunction("getItemCount") {
      NativeStore.get(context).count()
    }

    AsyncFunction("deleteAllCaptured") {
      NativeStore.get(context).deleteAll()
    }

    AsyncFunction("getDiagnostics") {
      Diagnostics.snapshot() + mapOf(
        "ignoringBatteryOptimizations" to isIgnoringBatteryOptimizations(),
        "triage" to Triage.Stats.snapshot()
      )
    }

    AsyncFunction("isIgnoringBatteryOptimizations") {
      isIgnoringBatteryOptimizations()
    }

    Function("requestIgnoreBatteryOptimizations") {
      startSettings(
        Intent(
          Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
          Uri.parse("package:${context.packageName}")
        )
      )
      null
    }
  }

  /**
   * Opens a system settings screen. Some phones lack a screen or refuse it; an exception here would
   * reach JS from a button press and close the app, so fall back to Vera's app info page.
   */
  private fun startSettings(intent: Intent) {
    val ctx = appContext.reactContext ?: return
    try {
      ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (e: Exception) {
      Diagnostics.log("settings screen ${intent.action} unavailable: ${e.message}")
      try {
        ctx.startActivity(
          Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
      } catch (_: Exception) {
      }
    }
  }

  private fun isIgnoringBatteryOptimizations(): Boolean {
    val ctx = appContext.reactContext ?: return false
    val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
    return pm.isIgnoringBatteryOptimizations(ctx.packageName)
  }

  private fun isAccessibilityServiceEnabled(): Boolean {
    val ctx = appContext.reactContext ?: return false
    val expected = "${ctx.packageName}/${AccessibilityReaderService::class.java.canonicalName}"
    val enabled = Settings.Secure.getString(
      ctx.contentResolver,
      Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
    ) ?: return false

    val splitter = TextUtils.SimpleStringSplitter(':')
    splitter.setString(enabled)
    while (splitter.hasNext()) {
      if (splitter.next().equals(expected, ignoreCase = true)) {
        return true
      }
    }
    return false
  }

  companion object {
    const val CONTENT_EVENT = "onContentEvent"
    const val MODEL_PROGRESS_EVENT = "onModelProgress"
    const val NUDGE_EVENT = "onNudge"
    const val EVAL_EVENT = "onEvalUpdate"

    @Volatile
    private var moduleRef: WeakReference<AccessibilityReaderModule>? = null

    fun emitEvalUpdate() {
      try {
        moduleRef?.get()?.sendEvent(EVAL_EVENT, emptyMap<String, Any?>())
      } catch (_: Exception) {
      }
    }

    fun emitNudge(type: String, minutes: Int) {
      try {
        moduleRef?.get()?.sendEvent(NUDGE_EVENT, mapOf("type" to type, "minutes" to minutes))
      } catch (_: Exception) {
      }
    }

    fun emitContentEvent(payload: Map<String, Any?>) {
      try {
        moduleRef?.get()?.sendEvent(CONTENT_EVENT, payload)
      } catch (_: Exception) {
        // JS side not running (app swiped away); the item is already in NativeStore.
      }
    }
  }
}
