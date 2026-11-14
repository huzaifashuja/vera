package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.cos
import kotlin.math.sin

class PostureSensorTest {
  private val g = 9.81
  private val still = 0.05
  private val moving = 1.2

  /** Gravity for a portrait phone tilted back [deg] degrees from vertical (screen facing up). */
  private fun tiltedBack(deg: Double) = Triple(0.0, g * cos(Math.toRadians(deg)), g * sin(Math.toRadians(deg)))

  private fun classify(v: Triple<Double, Double, Double>, gyro: Double?, landscape: Boolean = false) =
    InBed.classify(v.first, v.second, v.third, gyro, landscape)

  @Test fun uprightGripIsUpright() {
    assertEquals(Posture.UPRIGHT, classify(Triple(0.0, g, 0.0), still))
    assertEquals(Posture.UPRIGHT, classify(tiltedBack(40.0), still))
    // Looking down at the phone on the lap.
    assertEquals(Posture.UPRIGHT, classify(tiltedBack(60.0), moving))
  }

  @Test fun screenFacingDownAboveTheFaceIsLying() {
    assertEquals(Posture.LYING, classify(Triple(0.0, 0.0, -g), still))
    // Reclined: the screen faces down 45 degrees.
    assertEquals(Posture.LYING, classify(Triple(0.0, g * 0.7, -g * 0.7), still))
  }

  @Test fun lyingOnASideInPortraitIsLying() {
    assertEquals(Posture.LYING, classify(Triple(g, 0.0, 0.0), still))
    assertEquals(Posture.LYING, classify(Triple(-g * 0.9, g * 0.2, g * 0.3), still))
  }

  @Test fun sidewaysGripInLandscapeIsUpright() {
    assertEquals(Posture.UPRIGHT, classify(Triple(g, 0.0, 0.0), still, landscape = true))
    assertEquals(Posture.UPRIGHT, classify(Triple(-g * 0.8, 0.0, g * 0.6), still, landscape = true))
    // Landscape above the face still counts as lying.
    assertEquals(Posture.LYING, classify(Triple(g * 0.3, 0.0, -g * 0.95), still, landscape = true))
  }

  @Test fun lyingNeedsTheGyroscopeToSayStill() {
    assertEquals(Posture.UNKNOWN, classify(Triple(0.0, 0.0, -g), moving))
    assertEquals(Posture.UNKNOWN, classify(Triple(g, 0.0, 0.0), moving))
    // No gyroscope: stillness cannot be confirmed, so never lying.
    assertEquals(Posture.UNKNOWN, classify(Triple(0.0, 0.0, -g), null))
    // Just under and over the threshold.
    assertEquals(Posture.LYING, classify(Triple(0.0, 0.0, -g), InBed.STILL_GYRO_RMS - 0.01))
    assertEquals(Posture.UNKNOWN, classify(Triple(0.0, 0.0, -g), InBed.STILL_GYRO_RMS))
  }

  @Test fun flatFaceUpAndBadReadingsAreUnknown() {
    assertEquals(Posture.UNKNOWN, classify(Triple(0.0, 0.0, g), still))
    assertEquals(Posture.UNKNOWN, classify(Triple(0.0, -g, 0.0), still)) // upside down
    assertEquals(Posture.UNKNOWN, classify(Triple(0.0, 1.0, 0.5), still)) // far below 1 g
    assertEquals(Posture.UNKNOWN, classify(Triple(Double.NaN, 0.0, 0.0), still))
  }

  @Test fun reelIsMostlyLyingOnlyWithAMajority() {
    fun w(end: Long, p: Posture) = PostureSensor.Window(end, p)
    val windows = listOf(
      w(3_000, Posture.UPRIGHT),
      w(6_000, Posture.LYING),
      w(9_000, Posture.LYING),
      w(12_000, Posture.UNKNOWN),
      w(15_000, Posture.LYING)
    )
    assertTrue(InBed.mostlyLying(windows, 4_000, 15_000)) // 3 of 4 lying
    assertFalse(InBed.mostlyLying(windows, 0, 3_000)) // upright only
    assertFalse(InBed.mostlyLying(windows, 0, 5_500)) // one of two: not more than half
    // A short reel after the last window borrows it when close enough.
    assertTrue(InBed.mostlyLying(windows, 16_000, 17_000))
    assertFalse(InBed.mostlyLying(windows, 40_000, 41_000))
    assertFalse(InBed.mostlyLying(emptyList(), 0, 10_000))
  }

  @Test fun bedtimeIsNineInTheEveningToSixInTheMorning() {
    assertTrue(InBed.isBedtimeHour(21))
    assertTrue(InBed.isBedtimeHour(23))
    assertTrue(InBed.isBedtimeHour(0))
    assertTrue(InBed.isBedtimeHour(5))
    assertFalse(InBed.isBedtimeHour(6))
    assertFalse(InBed.isBedtimeHour(14))
    assertFalse(InBed.isBedtimeHour(20))
  }

  @Test fun bothSidesOfMidnightAreOneNight() {
    val evening = DayKeys.startOf("2026-11-14") + (23 * 60 + 30) * 60_000L
    val earlyMorning = DayKeys.startOf("2026-11-15") + 2 * 60 * 60_000L
    val nextEvening = DayKeys.startOf("2026-11-15") + 22 * 60 * 60_000L
    assertEquals("2026-11-14", InBed.nightOf(evening))
    assertEquals("2026-11-14", InBed.nightOf(earlyMorning))
    assertEquals("2026-11-15", InBed.nightOf(nextEvening))
  }
}
