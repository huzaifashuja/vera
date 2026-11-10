package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class FramePickTest {
  private fun flat(v: Int, n: Int = 64) = IntArray(n) { v }
  private fun checker(w: Int, h: Int) = IntArray(w * h) { i -> if ((i % w + i / w) % 2 == 0) 20 else 230 }

  @Test fun flatPictureHasNoDetailAndIsBlank() {
    val luma = flat(128)
    assertEquals(0.0, FramePick.detail(luma, 8, 8), 0.0)
    assertTrue(FramePick.score(FramePick.detail(luma, 8, 8), FramePick.spread(luma), 0) < 0)
  }

  @Test fun sharpPictureBeatsBlurryOne() {
    val sharp = checker(8, 8)
    val blurry = IntArray(64) { i -> 100 + (i % 8) * 4 } // a gentle gradient
    val s = FramePick.score(FramePick.detail(sharp, 8, 8), FramePick.spread(sharp), 0)
    val b = FramePick.score(FramePick.detail(blurry, 8, 8), FramePick.spread(blurry), 0)
    assertTrue(s > b)
  }

  @Test fun onScreenTextAddsToTheScoreUpToACap() {
    val base = FramePick.score(10.0, 40.0, 0)
    assertTrue(FramePick.score(10.0, 40.0, 3) > base)
    assertEquals(FramePick.score(10.0, 40.0, 8), FramePick.score(10.0, 40.0, 30), 0.0)
  }

  @Test fun blackFrameNeverBeatsARealOne() {
    val black = flat(5)
    val blankScore = FramePick.score(FramePick.detail(black, 8, 8), FramePick.spread(black), 20)
    assertTrue(blankScore < FramePick.score(1.0, 40.0, 0))
  }

  @Test fun keepsTheBestThreeAcrossTheReel() {
    assertEquals(FramePick.KEEP_APPEND, FramePick.slotFor(listOf(5.0, 6.0), 1.0, 3))
    // Full: a better frame replaces the weakest, a worse one is dropped.
    assertEquals(0, FramePick.slotFor(listOf(5.0, 9.0, 7.0), 8.0, 3))
    assertEquals(FramePick.DROP, FramePick.slotFor(listOf(5.0, 9.0, 7.0), 4.0, 3))
  }

  @Test fun bestFrameComesFirst() {
    assertEquals(listOf(1, 2, 0), FramePick.bestFirst(listOf(2.0, 9.0, 5.0)))
  }
}
