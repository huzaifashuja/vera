package expo.modules.accessibilityreader

import android.content.Context
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView

/**
 * The views every Lumi box is built from (BrainrotBox, LyingBox, SortActivity), so the overlay and
 * the see-through Vera screen look the same. Colours follow src/theme.ts.
 */
class BoxViews(private val ctx: Context) {
  private val density = ctx.resources.displayMetrics.density
  fun dp(v: Int) = (v * density).toInt()

  fun label(text: String, sizeSp: Float, color: Int, bold: Boolean = false, serif: Boolean = false) =
    TextView(ctx).apply {
      this.text = text
      setTextColor(color)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
      typeface = Typeface.create(if (serif) Typeface.SERIF else Typeface.SANS_SERIF, if (bold) Typeface.BOLD else Typeface.NORMAL)
      setLineSpacing(0f, 1.25f)
    }

  fun title(text: String) = label(text, 22f, INK, bold = true, serif = true).apply {
    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) isAccessibilityHeading = true
  }

  /** Lumi's face, round with a sage ring like the avatar in the app. */
  fun mascot(res: Int) = ImageView(ctx).apply {
    setImageBitmap(Lumi.face(ctx, res))
    scaleType = ImageView.ScaleType.FIT_CENTER
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  fun button(text: String, primary: Boolean, onClick: () -> Unit) = Button(ctx).apply {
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

  /** The white card: Lumi on top, text, then the buttons (20 dp above the first, 4 between). */
  fun card(children: List<View>): LinearLayout = LinearLayout(ctx).apply {
    orientation = LinearLayout.VERTICAL
    setPadding(dp(24), dp(24), dp(24), dp(16))
    background = GradientDrawable().apply {
      cornerRadius = dp(24).toFloat()
      setColor(SURFACE)
    }
    elevation = dp(8).toFloat()
    var previous: View? = null
    for (child in children) {
      if (child is ImageView && previous == null) {
        addView(child, LinearLayout.LayoutParams(dp(88), dp(88)).apply { gravity = Gravity.CENTER_HORIZONTAL })
      } else {
        val top = when {
          previous == null -> 0
          child is Button -> if (previous is Button) 4 else 20
          previous is ImageView -> 12
          else -> 8
        }
        addView(child, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(top) })
      }
      previous = child
    }
  }

  companion object {
    // Vera palette, as in src/theme.ts.
    const val INK = 0xFF152920.toInt() // Deep Charcoal
    const val INK2 = 0xFF2B4036.toInt()
    const val MUTED = 0xFF4A5D54.toInt() // Muted Pine
    const val SURFACE = 0xFFFFFFFF.toInt()
    const val SUNK = 0xFFF2F6F3.toInt() // well inside a card
    const val TRACK = 0xFFE2E8E5.toInt() // Soft Slate
    const val PRIMARY = 0xFF1B4332.toInt() // Deep Forest Green
    const val PRIMARY_INK = 0xFF1B4332.toInt()
    const val ON_PRIMARY = 0xFFF9FBF9.toInt() // Pure Linen
    const val ACCENT = 0xFFD97A53.toInt() // Terracotta Coral
    const val SCRIM = 0xB31A2233.toInt() // Midnight Navy, the hero colour, dimming the feed

    /**
     * The dimmed full-screen layer that holds the card, centred and scrollable when the card is
     * taller than the screen. It takes the touches behind it.
     */
    fun scrim(ctx: Context, card: View): FrameLayout {
      val d = ctx.resources.displayMetrics.density
      val column = LinearLayout(ctx).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER
        setPadding((24 * d).toInt(), (32 * d).toInt(), (24 * d).toInt(), (32 * d).toInt())
        addView(card, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
      }
      val scroll = android.widget.ScrollView(ctx).apply {
        isFillViewport = true
        addView(column, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
      }
      return FrameLayout(ctx).apply {
        setBackgroundColor(SCRIM)
        isClickable = true // the feed behind waits for a choice
        addView(scroll, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
      }
    }
  }
}
