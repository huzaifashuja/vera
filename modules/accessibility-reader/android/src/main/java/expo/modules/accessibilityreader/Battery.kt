package expo.modules.accessibilityreader

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager

/** The on-device model only runs with the battery at 20% or more, or while charging. */
object Battery {
  fun ok(ctx: Context): Boolean {
    val status = ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) ?: return true
    val level = status.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
    val scale = status.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
    val plugged = status.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0
    return plugged || level < 0 || level * 100 / scale >= 20
  }
}
