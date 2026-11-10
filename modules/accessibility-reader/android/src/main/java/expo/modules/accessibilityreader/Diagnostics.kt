package expo.modules.accessibilityreader

import android.util.Log

/** In-process counters so the Capture screen (and logcat) can show why capture is or isn't working. */
object Diagnostics {
  const val TAG = "SukoonA11y"

  @Volatile var serviceConnected = false
  @Volatile var sessionApp: String? = null
  @Volatile var ticking = false
  @Volatile var lastTickAt = 0L
  @Volatile var shotsOk = 0
  @Volatile var shotsFailed = 0
  @Volatile var lastErrorCode: Int? = null
  @Volatile var lastErrorAt = 0L
  @Volatile var reelsFlushed = 0
  @Volatile var lastFlushAt = 0L

  fun log(msg: String) = Log.i(TAG, msg)

  fun shotFailed(code: Int) {
    shotsFailed += 1
    lastErrorCode = code
    lastErrorAt = System.currentTimeMillis()
    Log.w(TAG, "screenshot failed code=$code (${describe(code)})")
  }

  /** Error codes from AccessibilityService.ERROR_TAKE_SCREENSHOT_*. */
  fun describe(code: Int?): String = when (code) {
    null -> "none"
    1 -> "internal error"
    2 -> "no accessibility access (switch the service off and on again)"
    3 -> "called too soon after the previous screenshot"
    4 -> "invalid display"
    5 -> "invalid window"
    6 -> "secure window (app blocks screenshots)"
    else -> "unknown"
  }

  fun snapshot(): Map<String, Any?> = mapOf(
    "serviceConnected" to serviceConnected,
    "sessionApp" to sessionApp,
    "ticking" to ticking,
    "lastTickAt" to lastTickAt.toDouble(),
    "shotsOk" to shotsOk,
    "shotsFailed" to shotsFailed,
    "lastErrorCode" to lastErrorCode,
    "lastErrorText" to describe(lastErrorCode),
    "lastErrorAt" to lastErrorAt.toDouble(),
    "reelsFlushed" to reelsFlushed,
    "lastFlushAt" to lastFlushAt.toDouble()
  )
}
