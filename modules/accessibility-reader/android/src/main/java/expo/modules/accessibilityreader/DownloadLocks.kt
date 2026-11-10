package expo.modules.accessibilityreader

import android.content.Context
import android.net.wifi.WifiManager
import android.os.Build
import android.os.PowerManager

/**
 * A partial wake lock and a Wi-Fi lock held while a model downloads, so leaving the app or
 * turning the screen off does not stall a multi-gigabyte download. Both time out after
 * MAX_HOLD_MS as a safety net and are always released when the download stops.
 */
internal class DownloadLocks private constructor(
  private val wake: PowerManager.WakeLock?,
  private val wifi: WifiManager.WifiLock?
) {
  fun release() {
    try {
      if (wake?.isHeld == true) wake.release()
    } catch (_: Exception) {
    }
    try {
      if (wifi?.isHeld == true) wifi.release()
    } catch (_: Exception) {
    }
  }

  companion object {
    private const val MAX_HOLD_MS = 2 * 60 * 60_000L

    fun acquire(ctx: Context, pack: String): DownloadLocks {
      val wake = try {
        (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager)
          .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "sukoon:model-$pack")
          .apply {
            setReferenceCounted(false)
            acquire(MAX_HOLD_MS)
          }
      } catch (e: Exception) {
        Diagnostics.log("download wake lock unavailable: ${e.message}")
        null
      }
      val wifi = try {
        @Suppress("DEPRECATION")
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) WifiManager.WIFI_MODE_FULL_HIGH_PERF else WifiManager.WIFI_MODE_FULL
        (ctx.getSystemService(Context.WIFI_SERVICE) as WifiManager)
          .createWifiLock(mode, "sukoon:model-$pack")
          .apply {
            setReferenceCounted(false)
            acquire()
          }
      } catch (e: Exception) {
        Diagnostics.log("download wifi lock unavailable: ${e.message}")
        null
      }
      return DownloadLocks(wake, wifi)
    }
  }
}
