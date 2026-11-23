package expo.modules.accessibilityreader

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.os.Build
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import org.json.JSONObject

/**
 * Streak notifications scheduled with AlarmManager so they fire after the app is killed,
 * and are rescheduled after a reboot. JS computes the schedule; this only delivers it.
 */
object StreakNotifier {
  private const val CHANNEL_ID = "sukoon_streak"
  private const val PREF_ITEMS = "streak_items"
  const val ACTION_FIRE = "expo.modules.accessibilityreader.STREAK_FIRE"

  data class Item(val id: String, val atMs: Long, val title: String, val body: String, val mood: String)

  fun schedule(ctx: Context, items: List<Item>) {
    cancelAll(ctx)
    val future = items.filter { it.atMs > System.currentTimeMillis() }
    save(ctx, future)
    future.forEach { arm(ctx, it) }
    Diagnostics.log("streak notifications scheduled: ${future.size}")
  }

  /** One more reminder on top of the schedule (Lumi's "In 1 hour" button). */
  fun add(ctx: Context, item: Item) {
    save(ctx, load(ctx).filter { it.id != item.id } + item)
    arm(ctx, item)
  }

  fun cancelAll(ctx: Context) {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    load(ctx).forEach { am.cancel(pendingIntent(ctx, it)) }
    save(ctx, emptyList())
  }

  /** After reboot or app update: alarms are gone, so arm the saved future ones again. */
  fun rearm(ctx: Context) {
    val future = load(ctx).filter { it.atMs > System.currentTimeMillis() }
    save(ctx, future)
    future.forEach { arm(ctx, it) }
  }

  fun fire(ctx: Context, intent: Intent) {
    val id = intent.getStringExtra("id") ?: return
    val item = load(ctx).firstOrNull { it.id == id } ?: return
    save(ctx, load(ctx).filter { it.id != id })

    val manager = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Streak reminders", NotificationManager.IMPORTANCE_DEFAULT).apply {
          description = "Gentle reminders about your daily small step"
        }
      )
    }
    // Lumi says it, with two answers: open the plan now, or hear from Lumi again in an hour.
    val notificationId = id.hashCode()
    val builder = Lumi.builder(ctx, CHANNEL_ID, item.title, item.body, mascotFor(ctx, item.mood))
      .setPriority(NotificationCompat.PRIORITY_DEFAULT)
    Lumi.openAction(ctx, "Open my plan")?.let { builder.addAction(it) }
    builder.addAction(
      Lumi.action(ctx, "In 1 hour", LumiActionReceiver.ACTION_LATER, notificationId) {
        putExtra("itemId", item.id)
        putExtra("title", item.title)
        putExtra("body", item.body)
        putExtra("mood", item.mood)
      }
    )
    val notification = builder.build()
    try {
      manager.notify(notificationId, notification)
    } catch (_: SecurityException) {
      // Notifications not allowed by the user.
    }
  }

  /** Uses mascot_<mood> when that drawable exists, else the default mascot. */
  private fun mascotFor(ctx: Context, mood: String): Int {
    @Suppress("DiscouragedApi")
    val id = ctx.resources.getIdentifier("mascot_$mood", "drawable", ctx.packageName)
    return if (id != 0) id else R.drawable.mascot
  }

  private fun arm(ctx: Context, item: Item) {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, item.atMs, pendingIntent(ctx, item))
  }

  private fun pendingIntent(ctx: Context, item: Item): PendingIntent =
    PendingIntent.getBroadcast(
      ctx,
      item.id.hashCode(),
      Intent(ctx, StreakAlarmReceiver::class.java).setAction(ACTION_FIRE).putExtra("id", item.id),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

  private fun save(ctx: Context, items: List<Item>) {
    val arr = JSONArray()
    items.forEach {
      arr.put(
        JSONObject().put("id", it.id).put("atMs", it.atMs).put("title", it.title)
          .put("body", it.body).put("mood", it.mood)
      )
    }
    ServicePrefs.prefs(ctx).edit().putString(PREF_ITEMS, arr.toString()).apply()
  }

  private fun load(ctx: Context): List<Item> {
    val raw = ServicePrefs.prefs(ctx).getString(PREF_ITEMS, null) ?: return emptyList()
    val arr = JSONArray(raw)
    return List(arr.length()) {
      val o = arr.getJSONObject(it)
      Item(o.getString("id"), o.getLong("atMs"), o.getString("title"), o.getString("body"), o.optString("mood", "calm"))
    }
  }
}

class StreakAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == StreakNotifier.ACTION_FIRE) StreakNotifier.fire(context, intent)
  }
}

class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> StreakNotifier.rearm(context)
    }
  }
}
