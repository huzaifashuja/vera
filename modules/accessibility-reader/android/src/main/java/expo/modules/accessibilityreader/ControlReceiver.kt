package expo.modules.accessibilityreader

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Handles the Pause / Resume action on the status notification. The service reacts via prefs. */
class ControlReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == ACTION_TOGGLE_PAUSE) {
      ServicePrefs.setPaused(context, !ServicePrefs.isPaused(context))
    }
  }

  companion object {
    const val ACTION_TOGGLE_PAUSE = "expo.modules.accessibilityreader.TOGGLE_PAUSE"
  }
}
