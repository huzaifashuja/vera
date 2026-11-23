package expo.modules.accessibilityreader

import android.accessibilityservice.AccessibilityService
import android.content.Context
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

  // Vera palette, as in src/theme.ts.
  private const val INK = 0xFF152920.toInt() // Deep Charcoal
  private const val INK2 = 0xFF2B4036.toInt()
  private const val MUTED = 0xFF4A5D54.toInt() // Muted Pine
  private const val SURFACE = 0xFFFFFFFF.toInt()
  private const val PRIMARY = 0xFF1B4332.toInt() // Deep Forest Green
  private const val PRIMARY_INK = 0xFF1B4332.toInt()
  private const val ON_PRIMARY = 0xFFF9FBF9.toInt() // Pure Linen
  private const val SCRIM = 0xB3152920.toInt()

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
    val d = service.resources.displayMetrics.density
    fun dp(v: Int) = (v * d).toInt()
    fun label(text: String, sizeSp: Float, color: Int, bold: Boolean = false, serif: Boolean = false) =
      TextView(service).apply {
        this.text = text
        setTextColor(color)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
        typeface = Typeface.create(if (serif) Typeface.SERIF else Typeface.SANS_SERIF, if (bold) Typeface.BOLD else Typeface.NORMAL)
        setLineSpacing(0f, 1.25f)
      }

    val mascot = ImageView(service).apply {
      // Round, with a sage ring, like Lumi's avatar in the app.
      setImageBitmap(Lumi.face(service, R.drawable.mascot_bored))
      scaleType = ImageView.ScaleType.FIT_CENTER
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }
    val title = label(TITLE, 22f, INK, bold = true, serif = true).apply {
      if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) isAccessibilityHeading = true
    }
    val level = label(body(minutes), 16f, INK2)
    val limitLine = label("Your limit is $limit minutes per session.", 14f, MUTED)
    // Only for users who chose the daily Quran verse: the time-and-attention verse in English and its
    // reference, exactly as JS sent it (src/faith). Null when off, so the box is unchanged.
    val verse = ServicePrefs.faithVerseLine(service)?.let { label(it, 14f, PRIMARY_INK, serif = true) }
    val why = label(WHY, 14f, INK2)
    val source = label(SOURCE, 12f, MUTED)

    fun button(text: String, primary: Boolean, onClick: () -> Unit) = Button(service).apply {
      this.text = text
      isAllCaps = false
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
      setTextColor(if (primary) ON_PRIMARY else PRIMARY_INK)
      minHeight = dp(48)
      minimumHeight = dp(48)
      stateListAnimator = null
      background = GradientDrawable().apply {
        cornerRadius = dp(24).toFloat()
        if (primary) setColor(PRIMARY) else setColor(0)
      }
      setOnClickListener { onClick() }
    }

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
    val takeBreak = button("Take a break", primary = true) {
      Diagnostics.log("brainrot box: take a break")
      close()
      // Lumi's break hub, where Lumi suggests a short break; home screen if the app cannot open.
      if (!Lumi.openBreaks(service, "box")) service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)
    }
    val keepWatching = button("Keep watching", primary = false) {
      Diagnostics.log("brainrot box: keep watching")
      close()
    }

    val card = LinearLayout(service).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(24), dp(24), dp(24), dp(16))
      background = GradientDrawable().apply {
        cornerRadius = dp(24).toFloat()
        setColor(SURFACE)
      }
      elevation = dp(8).toFloat()
      fun gap(v: Int) = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(v) }
      addView(mascot, LinearLayout.LayoutParams(dp(88), dp(88)).apply { gravity = Gravity.CENTER_HORIZONTAL })
      addView(title, gap(12))
      addView(level, gap(8))
      addView(limitLine, gap(4))
      verse?.let { addView(it, gap(12)) }
      addView(why, gap(16))
      addView(source, gap(6))
      addView(takeBreak, gap(20))
      addView(keepWatching, gap(4))
    }

    root = FrameLayout(service).apply {
      setBackgroundColor(SCRIM)
      isClickable = true // the feed behind waits for a choice
      addView(
        card,
        FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER).apply {
          leftMargin = dp(24)
          rightMargin = dp(24)
        }
      )
    }
    return root
  }
}
