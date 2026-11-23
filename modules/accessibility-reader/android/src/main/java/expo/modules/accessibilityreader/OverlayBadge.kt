package expo.modules.accessibilityreader

import android.accessibilityservice.AccessibilityService
import android.graphics.BitmapFactory
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.view.ViewOutlineProvider
import android.view.WindowManager
import android.widget.ImageView

/**
 * Small mascot badge shown on top of an enabled target app so the user can see capture is on.
 * TYPE_ACCESSIBILITY_OVERLAY needs no SYSTEM_ALERT_WINDOW permission. Not touchable, not focusable.
 */
class OverlayBadge(private val service: AccessibilityService) {
  private val wm = service.getSystemService(WindowManager::class.java)
  private var view: ImageView? = null

  fun show(paused: Boolean) {
    val existing = view
    if (existing != null) {
      existing.alpha = if (paused) ALPHA_PAUSED else ALPHA_ON
      return
    }
    val density = service.resources.displayMetrics.density
    val size = (36 * density).toInt()
    val ring = (2 * density).toInt()

    val image = ImageView(service).apply {
      setImageBitmap(BitmapFactory.decodeResource(service.resources, R.drawable.mascot))
      scaleType = ImageView.ScaleType.CENTER_CROP
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(PAPER)
        setStroke(ring, SAGE)
      }
      setPadding(ring, ring, ring, ring)
      outlineProvider = ViewOutlineProvider.BACKGROUND
      clipToOutline = true
      alpha = if (paused) ALPHA_PAUSED else ALPHA_ON
      contentDescription = "Vera is on"
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }

    val params = WindowManager.LayoutParams(
      size,
      size,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.TOP or Gravity.END
      x = (6 * density).toInt()
      y = (service.resources.displayMetrics.heightPixels * 0.28f).toInt()
    }

    try {
      wm.addView(image, params)
      view = image
    } catch (e: Exception) {
      Diagnostics.log("badge add failed: ${e.message}")
    }
  }

  fun hide() {
    val v = view ?: return
    view = null
    try {
      wm.removeView(v)
    } catch (_: Exception) {
    }
  }

  companion object {
    private const val ALPHA_ON = 0.95f
    private const val ALPHA_PAUSED = 0.4f
    private const val PAPER = 0xFFF9FBF9.toInt() // Pure Linen
    private const val SAGE = 0xFF52796F.toInt() // Nordic Sage
  }
}
