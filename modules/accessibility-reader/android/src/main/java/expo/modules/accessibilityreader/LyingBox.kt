package expo.modules.accessibilityreader

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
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
 * The lying-down check-in box (LyingWindows): sleepy Lumi over the feed once the session's minutes
 * watched lying down reach the night limit (21:00 to 06:00) or the wind-down limit (the hour before
 * the usual bedtime). It counts any videos, so there is no brainrot wording here; the brainrot box
 * (BrainrotBox) is a separate check-in. The layout is the brainrot box's, so the two read as one family.
 *
 * Night copy cites Kheirinejad and others 2022 (doi 10.1007/s00779-022-01694-w, docs/RESEARCH.md),
 * worded as a link the study found. The wind-down copy only says "before bed" and makes no claim.
 */
object LyingBox {
  fun title(window: String) = if (window == LyingWindows.NIGHT) "Time to wind down?" else "Bedtime is coming up"

  fun body(window: String, minutes: Int) =
    if (window == LyingWindows.NIGHT) "Lumi here. About $minutes minutes of videos lying down tonight."
    else "Lumi here. About $minutes minutes of videos lying down, and your usual bedtime is in under an hour."

  fun limitLine(window: String, limit: Int) =
    if (window == LyingWindows.NIGHT) "Your limit is $limit minutes lying down at night."
    else "Your limit is $limit minutes lying down before bed."

  /** The paper's ratio, worded as approximate and as a link it found, not a promise. */
  private const val NIGHT_WHY =
    "In a study, every 10 minutes of phone use in bed went with about 9 more minutes awake that night."
  private const val NIGHT_SOURCE = "Kheirinejad and others, Personal and Ubiquitous Computing 2022."
  private const val WINDDOWN_WHY = "A few calm minutes before bed can make settling down easier. Keep watching is fine too."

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
  /** The window of the box on screen, for BoxGate. */
  private var shownWindow: String? = null

  /**
   * Opens the box for [window] (NIGHT or WINDDOWN) if Vera's accessibility service is running
   * and a target app is in front. Returns false when it cannot, so the caller sends a notification.
   */
  fun show(ctx: Context, window: String, minutes: Int, limit: Int, force: Boolean = false, onFailed: () -> Unit = {}): Boolean {
    val service = ctx as? AccessibilityService ?: return false
    if (Diagnostics.sessionApp == null && !force) return false
    main.post {
      if (shown != null) {
        BoxGate.release(window)
        return@post
      }
      try {
        val view = build(service, window, minutes, limit)
        val params = WindowManager.LayoutParams(
          WindowManager.LayoutParams.MATCH_PARENT,
          WindowManager.LayoutParams.MATCH_PARENT,
          WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
          WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
          PixelFormat.TRANSLUCENT
        )
        service.getSystemService(WindowManager::class.java).addView(view, params)
        shown = view
        shownWindow = window
        Diagnostics.log("lying box ($window) shown at $minutes of $limit min")
      } catch (e: Exception) {
        Diagnostics.log("lying box failed: ${e.message}")
        onFailed()
      }
    }
    return true
  }

  /** Closes the box, for example when the user leaves the feed or the service stops. */
  fun hide(ctx: Context) {
    main.post {
      val v = shown ?: return@post
      shown = null
      shownWindow?.let { BoxGate.closed(it) }
      shownWindow = null
      try {
        ctx.getSystemService(WindowManager::class.java).removeView(v)
      } catch (_: Exception) {
      }
    }
  }

  /** vera://break/breathe (App.tsx linking, Break: 'break/:id'). False when it could not open. */
  private fun openBreathe(ctx: Context): Boolean = try {
    ctx.startActivity(
      Intent(Intent.ACTION_VIEW, Uri.parse("vera://break/breathe?trigger=box"))
        .setPackage(ctx.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    )
    true
  } catch (e: Exception) {
    Diagnostics.log("lying box: could not open Breathe: ${e.message}")
    false
  }

  private fun build(service: AccessibilityService, window: String, minutes: Int, limit: Int): View {
    val night = window == LyingWindows.NIGHT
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
      // Sleepy Lumi, round with a sage ring like the avatar in the app.
      setImageBitmap(Lumi.face(service, R.drawable.mascot_sleepy))
      scaleType = ImageView.ScaleType.FIT_CENTER
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }
    val title = label(title(window), 22f, INK, bold = true, serif = true).apply {
      if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) isAccessibilityHeading = true
    }
    val level = label(body(window, minutes), 16f, INK2)
    val limitText = label(limitLine(window, limit), 14f, MUTED)
    val why = label(if (night) NIGHT_WHY else WINDDOWN_WHY, 14f, INK2)
    val source = if (night) label(NIGHT_SOURCE, 12f, MUTED) else null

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
      if (shown === root) {
        shown = null
        shownWindow = null
      }
      BoxGate.closed(window)
      try {
        service.getSystemService(WindowManager::class.java).removeView(root)
      } catch (_: Exception) {
      }
    }
    val windDown = button("Wind down", primary = true) {
      Diagnostics.log("lying box ($window): wind down")
      close()
      // Breathe directly, not a game; the break hub if that link fails, else the home screen.
      if (!openBreathe(service) && !Lumi.openBreaks(service, "box")) {
        service.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)
      }
    }
    val keepWatching = button("Keep watching", primary = false) {
      Diagnostics.log("lying box ($window): keep watching")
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
      addView(limitText, gap(4))
      addView(why, gap(16))
      source?.let { addView(it, gap(6)) }
      addView(windDown, gap(20))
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
