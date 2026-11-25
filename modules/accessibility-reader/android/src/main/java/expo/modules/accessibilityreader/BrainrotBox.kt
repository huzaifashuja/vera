package expo.modules.accessibilityreader

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView

/**
 * The brainrot check-in: a box that opens on top of Instagram, YouTube or TikTok once the
 * session's brainrot minutes reach the limit (NUDGE_BRAINROT_MIN, 10 by default).
 *
 * Why 10 minutes: in Chiossi et al. (CHI 2023, 60 adults), a 10 minute TikTok break lowered how
 * often people remembered a planned task from 80% to 49%; Twitter, YouTube and rest did not.
 * A review of 71 studies (Nguyen et al., Psychological Bulletin 2025) links heavier short-video
 * use with weaker attention (r = -0.38) and self-control (r = -0.41). Brainrot is only part of
 * what someone watches, so 10 brainrot minutes means at least 10 minutes of short videos.
 *
 * TYPE_ACCESSIBILITY_OVERLAY needs no extra permission. The scrim takes the touches, so the feed
 * waits until the user picks one of the two buttons.
 */
object BrainrotBox {
  const val TITLE = "Time for a brain break"

  fun body(minutes: Int) = "Lumi here. About $minutes minutes of brainrot or AI-made clips in this session."

  private const val WHY =
    "Why it matters: in a study of 60 adults, 10 minutes of TikTok lowered how often people " +
      "remembered a planned task from 80% to 49%. A review of 71 studies links heavy short-video use " +
      "with weaker attention."
  private const val SOURCE = "Chiossi and others, CHI 2023. Nguyen and others, Psychological Bulletin 2025."

  private const val INK2 = BoxViews.INK2
  private const val MUTED = BoxViews.MUTED
  private const val PRIMARY_INK = BoxViews.PRIMARY_INK

  private val main = Handler(Looper.getMainLooper())
  private var shown: View? = null

  /**
   * Opens the box if Vera's accessibility service is running and a target app is in front.
   * Returns false when it cannot, so the caller sends a notification instead.
   */
  fun show(ctx: Context, minutes: Int, limit: Int, force: Boolean = false, onFailed: () -> Unit = {}): Boolean {
    val service = ctx as? AccessibilityService ?: return false
    // force: the adb debug command, which opens it over whatever is on screen.
    if (Diagnostics.sessionApp == null && !force) return false
    main.post {
      if (shown != null) {
        BoxGate.release("brainrot")
        return@post
      }
      // With Gemini Nano: the same card on a see-through Vera screen, so Nano sorts meanwhile.
      if (SortActivity.hostsBoxes() && SortActivity.open(service, SortActivity.MODE_BRAINROT, minutes, limit)) {
        Diagnostics.log("brainrot box shown as sorting screen at $minutes of $limit min")
        return@post
      }
      try {
        val view = build(service, minutes, limit)
        val params = WindowManager.LayoutParams(
          WindowManager.LayoutParams.MATCH_PARENT,
          WindowManager.LayoutParams.MATCH_PARENT,
          WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
          WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
          PixelFormat.TRANSLUCENT
        )
        service.getSystemService(WindowManager::class.java).addView(view, params)
        shown = view
        Diagnostics.log("brainrot box shown at $minutes of $limit min")
      } catch (e: Exception) {
        Diagnostics.log("brainrot box failed: ${e.message}")
        onFailed()
      }
    }
    return true
  }

  /** Closes the box, for example when the service stops. */
  fun hide(ctx: Context) {
    SortActivity.dismiss()
    main.post {
      val v = shown ?: return@post
      shown = null
      BoxGate.closed("brainrot")
      try {
        ctx.getSystemService(WindowManager::class.java).removeView(v)
      } catch (_: Exception) {
      }
    }
  }

  private fun build(service: AccessibilityService, minutes: Int, limit: Int): View {
    lateinit var root: FrameLayout
    val close = {
      if (shown === root) shown = null
      // The 10 minute gap before any other box starts now (BoxGate).
      BoxGate.closed("brainrot")
      try {
        service.getSystemService(WindowManager::class.java).removeView(root)
      } catch (_: Exception) {
      }
    }
    val card = card(service, minutes, limit, onClose = close, onHome = {
      service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)
    })
    root = BoxViews.scrim(service, card)
    return root
  }

  /**
   * The box's card, for the overlay above or for SortActivity (the same card on a see-through
   * Vera screen, so Gemini Nano can sort the waiting videos while it is open). [extra] goes above
   * the buttons; [onClose] closes whichever host shows it.
   */
  fun card(ctx: Context, minutes: Int, limit: Int, onClose: () -> Unit, onHome: () -> Unit, extra: View? = null): View {
    val v = BoxViews(ctx)
    val mascot = v.mascot(R.drawable.mascot_bored)
    val title = v.title(TITLE)
    val level = v.label(body(minutes), 16f, INK2)
    val limitLine = v.label("Your limit is $limit minutes per session.", 14f, MUTED)
    // Only for users who chose the daily Quran verse: the time-and-attention verse in English and its
    // reference, exactly as JS sent it (src/faith). Null when off, so the box is unchanged.
    val verse = ServicePrefs.faithVerseLine(ctx)?.let { v.label(it, 14f, PRIMARY_INK, serif = true) }
    val why = v.label(WHY, 14f, INK2)
    val source = v.label(SOURCE, 12f, MUTED)
    val takeBreak = v.button("Take a break", primary = true) {
      Diagnostics.log("brainrot box: take a break")
      onClose()
      // Lumi's break hub, where Lumi suggests a short break; home screen if the app cannot open.
      if (!Lumi.openBreaks(ctx, "box")) onHome()
    }
    // Lumi's chat, opened with the check-in as its context (App.tsx linking, Lumi: 'lumi').
    val talk = v.button("Talk to Lumi", primary = false) {
      Diagnostics.log("brainrot box: talk to Lumi")
      onClose()
      if (!openLumi(ctx, "checkin_brainrot")) onHome()
    }
    val keepWatching = v.button("Keep watching", primary = false) {
      Diagnostics.log("brainrot box: keep watching")
      onClose()
    }
    return v.card(listOfNotNull(mascot, title, level, limitLine, verse, why, source, extra, takeBreak, talk, keepWatching))
  }

  /** vera://lumi?entry=... opens Lumi's chat in Vera. False when it could not open. */
  fun openLumi(ctx: Context, entry: String): Boolean = try {
    ctx.startActivity(
      Intent(Intent.ACTION_VIEW, Uri.parse("vera://lumi?entry=$entry"))
        .setPackage(ctx.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    )
    true
  } catch (e: Exception) {
    Diagnostics.log("check-in box: could not open Lumi: ${e.message}")
    false
  }
}
