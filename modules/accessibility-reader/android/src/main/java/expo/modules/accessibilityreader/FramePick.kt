package expo.modules.accessibilityreader

import kotlin.math.abs
import kotlin.math.sqrt

/**
 * Chooses which screenshots of a reel are worth keeping, and which ones the model sees.
 *
 * Screenshots only start once a reel has been on screen for FRAME_DELAY_MS (CaptureSession), so
 * swipe transitions and loading frames are already gone. Of the rest, a frame scores higher when
 * the picture has more detail (sharp edges rather than blur or a flat fill) and when it carries
 * on-screen text (captions often say what the reel is about). Blank frames (black, white, a
 * fade) score below everything. Pure functions, so they are unit-tested.
 */
object FramePick {
  /** Below this brightness spread a frame is blank (a black frame, a fade, a loading screen). */
  const val BLANK_STD = 12.0
  /** Points per OCR line, up to OCR_LINES_MAX lines, on top of the detail score. */
  private const val OCR_POINTS = 3.0
  private const val OCR_LINES_MAX = 8

  /**
   * Detail of a small grayscale picture (0..255 per pixel, row by row): the mean difference
   * between neighbouring pixels. Blurry or flat pictures score low, sharp ones high.
   */
  fun detail(luma: IntArray, width: Int, height: Int): Double {
    if (width < 2 || height < 2 || luma.size < width * height) return 0.0
    var sum = 0L
    var n = 0
    for (y in 0 until height - 1) {
      for (x in 0 until width - 1) {
        val i = y * width + x
        sum += abs(luma[i] - luma[i + 1]) + abs(luma[i] - luma[i + width])
        n += 2
      }
    }
    return if (n == 0) 0.0 else sum.toDouble() / n
  }

  /** Standard deviation of the brightness. */
  fun spread(luma: IntArray): Double {
    if (luma.isEmpty()) return 0.0
    val mean = luma.average()
    var acc = 0.0
    for (v in luma) acc += (v - mean) * (v - mean)
    return sqrt(acc / luma.size)
  }

  /** One number per frame; higher is better. Blank frames are always negative. */
  fun score(detail: Double, spread: Double, ocrLines: Int): Double {
    if (spread < BLANK_STD) return -1.0
    return detail + OCR_POINTS * ocrLines.coerceIn(0, OCR_LINES_MAX)
  }

  /**
   * Where a new distinct frame goes among the kept ones: KEEP_APPEND when there is room,
   * the index of the weakest kept frame when the new one beats it, or DROP.
   */
  fun slotFor(kept: List<Double>, candidate: Double, max: Int): Int {
    if (kept.size < max) return KEEP_APPEND
    val weakest = kept.indices.minByOrNull { kept[it] } ?: return DROP
    return if (candidate > kept[weakest]) weakest else DROP
  }

  /** Indices of the kept frames, best first: the model gets the first one. */
  fun bestFirst(scores: List<Double>): List<Int> = scores.indices.sortedByDescending { scores[it] }

  const val KEEP_APPEND = -1
  const val DROP = -2
}
