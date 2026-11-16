package expo.modules.accessibilityreader

import android.accessibilityservice.AccessibilityService
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Rect
import androidx.core.app.NotificationCompat
import androidx.core.app.Person
import androidx.core.graphics.drawable.IconCompat

/**
 * Suki the camel, the voice of every Sukoon notification. A notification reads as a chat message
 * from Suki (her face, her name, a speech bubble) with one or two buttons to answer her:
 * streak reminders offer "Open my plan" and "In 1 hour", scrolling check-ins "Take a break" and
 * "Keep going". The buttons are handled by SukiActionReceiver without opening the app.
 */
object Suki {
  const val NAME = "Suki"

  private val faceCache = HashMap<Int, Bitmap>()

  /**
   * Suki cropped to a circle with a thin brass ring, the same look as her avatar in the app.
   * [res] is a pose drawable (mascot_<mood>.png, transparent, from scripts/make-poses.mjs) or the
   * default mascot. The circle is filled with a soft brass tint first so a transparent pose has a
   * backdrop. Used by the brainrot box, the notification icon and the chat avatar. Made once per
   * drawable and kept.
   */
  fun face(ctx: Context, res: Int = R.drawable.mascot): Bitmap = synchronized(this) {
    faceCache[res] ?: run {
      val src = BitmapFactory.decodeResource(ctx.resources, res)
        ?: BitmapFactory.decodeResource(ctx.resources, R.drawable.mascot)
      val size = minOf(src.width, src.height)
      val out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(out)
      val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
      paint.color = 0xFFF1E5D1.toInt() // brassSoft, as in src/theme.ts
      val r = size / 2f
      canvas.drawCircle(r, r, r, paint)
      paint.xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_ATOP)
      val left = (src.width - size) / 2
      val top = (src.height - size) / 2
      canvas.drawBitmap(src, Rect(left, top, left + size, top + size), Rect(0, 0, size, size), paint)
      val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = size * 0.035f
        color = 0xFFB4905A.toInt() // Brushed Brass
      }
      canvas.drawCircle(r, r, r - ring.strokeWidth / 2, ring)
      out.also { faceCache[res] = it }
    }
  }

  private fun person(ctx: Context): Person = Person.Builder()
    .setName(NAME)
    .setIcon(IconCompat.createWithBitmap(face(ctx)))
    .setKey("suki")
    .build()

  /** The user's side of the chat; never shown as a message, only needed by the style. */
  private fun you(): Person = Person.Builder().setName("You").setKey("you").build()

  /** A chat from Suki: the title on top, her message in a bubble, her face beside it. */
  fun builder(ctx: Context, channel: String, title: String, message: String, largeIcon: Int = R.drawable.mascot): NotificationCompat.Builder {
    val style = NotificationCompat.MessagingStyle(you())
      .setConversationTitle(title)
      .setGroupConversation(true)
      .addMessage(message, System.currentTimeMillis(), person(ctx))
    val open = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let {
      PendingIntent.getActivity(ctx, title.hashCode(), it, PendingIntent.FLAG_IMMUTABLE)
    }
    return NotificationCompat.Builder(ctx, channel)
      .setContentTitle(title)
      .setContentText("$NAME: $message")
      .setStyle(style)
      .setSmallIcon(R.drawable.ic_stat_sukoon)
      .setLargeIcon(if (largeIcon == R.drawable.mascot) face(ctx) else BitmapFactory.decodeResource(ctx.resources, largeIcon))
      .setContentIntent(open)
      .setAutoCancel(true)
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
  }

  /** A button that opens the app (the plan on Today). */
  fun openAction(ctx: Context, label: String): NotificationCompat.Action? {
    val open = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let {
      PendingIntent.getActivity(ctx, ("open" + label).hashCode(), it, PendingIntent.FLAG_IMMUTABLE)
    } ?: return null
    return NotificationCompat.Action.Builder(R.drawable.ic_stat_sukoon, label, open).build()
  }

  /** sukoon://breaks: Suki's break hub, where she suggests a short break (src/screens/breaks). */
  fun breaksIntent(ctx: Context, trigger: String): Intent =
    Intent(Intent.ACTION_VIEW, android.net.Uri.parse("sukoon://breaks?trigger=$trigger"))
      .setPackage(ctx.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)

  /** Opens the break hub; false when the app could not be opened (then the caller goes home). */
  fun openBreaks(ctx: Context, trigger: String): Boolean = try {
    ctx.startActivity(breaksIntent(ctx, trigger))
    true
  } catch (e: Exception) {
    Diagnostics.log("suki: could not open the break hub: ${e.message}")
    false
  }

  /** A button that opens Suki's break hub directly (an activity, so no background trampoline). */
  fun breakAction(ctx: Context, label: String, notificationId: Int): NotificationCompat.Action {
    val pending = PendingIntent.getActivity(
      ctx,
      ("break" + notificationId).hashCode(),
      breaksIntent(ctx, "notification"),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    return NotificationCompat.Action.Builder(R.drawable.ic_stat_sukoon, label, pending).build()
  }

  /** A button handled in the background by SukiActionReceiver. */
  fun action(ctx: Context, label: String, what: String, notificationId: Int, extras: Intent.() -> Unit = {}): NotificationCompat.Action {
    val intent = Intent(ctx, SukiActionReceiver::class.java)
      .setAction(what)
      .putExtra(SukiActionReceiver.EXTRA_NOTIFICATION, notificationId)
      .apply(extras)
    val pending = PendingIntent.getBroadcast(
      ctx,
      (what + notificationId).hashCode(),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    return NotificationCompat.Action.Builder(R.drawable.ic_stat_sukoon, label, pending).build()
  }
}

/** Answers to Suki's buttons. Only this app can send these (the receiver is not exported). */
class SukiActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getIntExtra(EXTRA_NOTIFICATION, 0)
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    manager.cancel(id)
    when (intent.action) {
      ACTION_LATER -> {
        val item = StreakNotifier.Item(
          id = (intent.getStringExtra("itemId") ?: "later") + ":later",
          atMs = System.currentTimeMillis() + LATER_MS,
          title = intent.getStringExtra("title") ?: return,
          body = intent.getStringExtra("body") ?: return,
          mood = intent.getStringExtra("mood") ?: "calm"
        )
        StreakNotifier.add(context, item)
        Diagnostics.log("suki: reminder again in 1 hour")
      }
      ACTION_BREAK -> {
        // Same as the brainrot box: back to the home screen, through the accessibility service.
        val ok = AccessibilityReaderService.running?.get()?.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME) == true
        Diagnostics.log("suki: take a break (${if (ok) "went home" else "service not running"})")
      }
      ACTION_OK -> Diagnostics.log("suki: keep going")
    }
  }

  companion object {
    const val EXTRA_NOTIFICATION = "notification"
    const val ACTION_LATER = "expo.modules.accessibilityreader.SUKI_LATER"
    const val ACTION_BREAK = "expo.modules.accessibilityreader.SUKI_BREAK"
    const val ACTION_OK = "expo.modules.accessibilityreader.SUKI_OK"
    private const val LATER_MS = 60 * 60_000L
  }
}
