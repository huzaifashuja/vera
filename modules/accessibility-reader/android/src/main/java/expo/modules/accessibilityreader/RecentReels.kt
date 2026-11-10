package expo.modules.accessibilityreader

import android.content.Context

/**
 * The last few reels per app (their caption keys and when they ended), kept in a private file so
 * the rewatch check still works after Android restarts the service. Captions are already in the
 * local database; this holds at most a few per app and is wiped with "delete all data".
 */
object RecentReels {
  private const val FILE = "sukoon_recent"
  private const val KEY = "recent"

  private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  fun load(ctx: Context): String? = prefs(ctx).getString(KEY, null)

  fun save(ctx: Context, json: String) {
    prefs(ctx).edit().putString(KEY, json).apply()
  }

  fun clear(ctx: Context) {
    prefs(ctx).edit().clear().apply()
  }
}
