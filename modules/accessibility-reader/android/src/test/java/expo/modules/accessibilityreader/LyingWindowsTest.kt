package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar

class LyingWindowsTest {
  private fun at(h: Int, m: Int = 0, day: Int = 14): Long = Calendar.getInstance().apply {
    set(2026, Calendar.NOVEMBER, day, h, m, 0)
    set(Calendar.MILLISECOND, 0)
  }.timeInMillis

  private fun min(h: Int, m: Int = 0) = h * 60 + m

  // --- the window choice ---

  @Test fun nightIs21To06WhateverTheBedtime() {
    assertEquals(LyingWindows.NIGHT, LyingWindows.windowAt(min(21), null))
    assertEquals(LyingWindows.NIGHT, LyingWindows.windowAt(min(23, 30), min(22)))
    assertEquals(LyingWindows.NIGHT, LyingWindows.windowAt(min(5, 59), min(21)))
    assertEquals(LyingWindows.DAY, LyingWindows.windowAt(min(6), null))
    assertEquals(LyingWindows.DAY, LyingWindows.windowAt(min(20, 59), null))
  }

  @Test fun winddownIsTheHourBeforeAnEarlyBedtime() {
    // Health Connect average 21:30: wind-down 20:30 to 21:00, then night.
    val bed = min(21, 30)
    assertEquals(LyingWindows.DAY, LyingWindows.windowAt(min(20, 29), bed))
    assertEquals(LyingWindows.WINDDOWN, LyingWindows.windowAt(min(20, 30), bed))
    assertEquals(LyingWindows.WINDDOWN, LyingWindows.windowAt(min(20, 59), bed))
    assertEquals(LyingWindows.NIGHT, LyingWindows.windowAt(min(21), bed))
    // 20:00 bedtime: the whole 19:00 to 20:00 hour.
    assertEquals(LyingWindows.WINDDOWN, LyingWindows.windowAt(min(19, 15), min(20)))
    assertEquals(LyingWindows.DAY, LyingWindows.windowAt(min(20, 15), min(20)))
  }

  @Test fun setupBedtimesNeverStartBefore21() {
    // before_22 = 22:00, 22_23 = 22:30, 23_00 = 23:30, 00_01 = 00:30, after_01 = 01:30.
    for (bed in listOf(min(22), min(22, 30), min(23, 30), 30, 90)) {
      assertNull(LyingWindows.winddownStart(bed))
      assertEquals(LyingWindows.DAY, LyingWindows.windowAt(min(20, 30), bed))
    }
  }

  @Test fun noBedtimeMeansNoWinddown() {
    assertNull(LyingWindows.winddownStart(null))
    assertNull(LyingWindows.winddownStart(-1))
    assertEquals(LyingWindows.DAY, LyingWindows.windowAt(min(20, 30), null))
  }

  @Test fun windowOfReadsLocalTime() {
    assertEquals(LyingWindows.NIGHT, LyingWindows.windowOf(at(23), null))
    assertEquals(LyingWindows.WINDDOWN, LyingWindows.windowOf(at(20, 40), min(21, 30)))
    assertEquals(LyingWindows.DAY, LyingWindows.windowOf(at(14), min(21, 30)))
  }

  // --- the lying / inBed split ---

  @Test fun lyingHoldsAtAnyHourInBedOnlyAtNight() {
    assertTrue(LyingWindows.inBed(true, at(23)))
    assertTrue(LyingWindows.inBed(true, at(2)))
    assertFalse(LyingWindows.inBed(true, at(14)))
    assertFalse(LyingWindows.inBed(true, at(20, 30)))
    assertFalse(LyingWindows.inBed(false, at(23)))
  }

  // --- once per night, evening or session ---

  private fun decide(
    window: String,
    minutes: Double,
    now: Long,
    limit: Double = LyingWindows.DEFAULT_MIN.getValue(window),
    sentThisSession: Boolean = false,
    sentKey: String? = null,
    capReached: Boolean = false,
    boxCanOpen: Boolean = true,
    boxOnScreen: Boolean = false,
    off: Boolean = false
  ) = LyingWindows.decide(window, minutes, limit, true, off, sentThisSession, now, sentKey, capReached, boxCanOpen, boxOnScreen)

  @Test fun firesAtEachLimit() {
    assertEquals(LyingWindows.Outcome.WAIT, decide(LyingWindows.NIGHT, 9.9, at(23)))
    assertEquals(LyingWindows.Outcome.FIRE, decide(LyingWindows.NIGHT, 10.0, at(23)))
    assertEquals(LyingWindows.Outcome.WAIT, decide(LyingWindows.WINDDOWN, 14.0, at(20, 40)))
    assertEquals(LyingWindows.Outcome.FIRE, decide(LyingWindows.WINDDOWN, 15.0, at(20, 40)))
    assertEquals(LyingWindows.Outcome.WAIT, decide(LyingWindows.DAY, 29.0, at(14)))
    assertEquals(LyingWindows.Outcome.FIRE, decide(LyingWindows.DAY, 30.0, at(14)))
  }

  @Test fun oncePerNightAcrossSessions() {
    val night = InBed.nightOf(at(23))
    // 01:00 the next day belongs to the same night.
    assertEquals(LyingWindows.Outcome.ALREADY_SENT, decide(LyingWindows.NIGHT, 12.0, at(1, day = 15), sentKey = night))
    assertEquals(LyingWindows.Outcome.FIRE, decide(LyingWindows.NIGHT, 12.0, at(23, day = 15), sentKey = night))
  }

  @Test fun oncePerEvening() {
    val evening = DayKeys.of(at(20, 40))
    assertEquals(LyingWindows.Outcome.ALREADY_SENT, decide(LyingWindows.WINDDOWN, 20.0, at(20, 50), sentKey = evening))
    assertEquals(LyingWindows.Outcome.FIRE, decide(LyingWindows.WINDDOWN, 20.0, at(20, 50, day = 15), sentKey = evening))
  }

  @Test fun dayOncePerSessionAndWithinTheCap() {
    assertEquals(LyingWindows.Outcome.WAIT, decide(LyingWindows.DAY, 40.0, at(14), sentThisSession = true))
    assertEquals(LyingWindows.Outcome.WAIT, decide(LyingWindows.DAY, 40.0, at(14), capReached = true))
  }

  @Test fun eachWindowHasItsOwnSwitch() {
    assertEquals(LyingWindows.Outcome.WAIT, decide(LyingWindows.NIGHT, 20.0, at(23), off = true))
    assertEquals(LyingWindows.Outcome.WAIT, decide(LyingWindows.DAY, 40.0, at(14), off = true))
    assertEquals(LyingWindows.Outcome.WAIT, decide(LyingWindows.DAY, 40.0, at(14), limit = 0.0))
  }

  @Test fun dayMinutesNeverFireTheNightBox() {
    // A tally per window: 45 minutes lying down at 14:00 leave the night count at zero.
    val tally = HashMap<String, Long>()
    fun watch(ms: Long, lying: Boolean, dwellMin: Int) {
      val w = LyingWindows.windowOf(ms, null)
      val inBed = LyingWindows.inBed(lying, ms)
      if (w == LyingWindows.NIGHT) { if (inBed) tally[w] = (tally[w] ?: 0L) + dwellMin * 60_000L }
      else if (lying) tally[w] = (tally[w] ?: 0L) + dwellMin * 60_000L
    }
    watch(at(14), lying = true, dwellMin = 45)
    val nightMin = (tally[LyingWindows.NIGHT] ?: 0L) / 60_000.0
    assertEquals(0.0, nightMin, 0.0)
    assertEquals(LyingWindows.Outcome.WAIT, decide(LyingWindows.NIGHT, nightMin, at(21, 5)))
    assertEquals(LyingWindows.Outcome.FIRE, decide(LyingWindows.DAY, 45.0, at(14, 45)))
  }

  // --- the box gate: brainrot and lying boxes never collide ---

  @Test fun sameVideoAtNightLyingWinsAndBrainrotWaits() {
    val gate = BoxGateState()
    val now = at(23)
    assertTrue(LyingWindows.lyingFirst(LyingWindows.NIGHT))
    assertEquals(LyingWindows.Outcome.FIRE, decide(LyingWindows.NIGHT, 10.0, now, boxCanOpen = gate.canOpen(now)))
    assertTrue(gate.reserve(LyingWindows.NIGHT, now))
    // Brainrot crossed on the same video: it may not open.
    assertFalse(gate.canOpen(now))
    assertFalse(gate.reserve("brainrot", now))
    assertEquals(LyingWindows.NIGHT, gate.open)
  }

  @Test fun sameVideoInWinddownLyingWins() {
    assertTrue(LyingWindows.lyingFirst(LyingWindows.WINDDOWN))
  }

  @Test fun sameVideoByDayBrainrotShowsAndTheNoteWaitsUntilItCloses() {
    val gate = BoxGateState()
    val now = at(14)
    assertFalse(LyingWindows.lyingFirst(LyingWindows.DAY))
    assertTrue(gate.reserve("brainrot", now))
    assertEquals(
      LyingWindows.Outcome.WAIT,
      decide(LyingWindows.DAY, 30.0, now, boxCanOpen = gate.canOpen(now), boxOnScreen = gate.onScreen)
    )
    gate.closed("brainrot", now + 60_000L)
    // The day note is only a notification: it goes out on the next video once the box is closed.
    assertTrue(gate.noteAllowed())
    assertEquals(
      LyingWindows.Outcome.FIRE,
      decide(LyingWindows.DAY, 31.0, now + 90_000L, boxCanOpen = gate.canOpen(now + 90_000L), boxOnScreen = gate.onScreen)
    )
  }

  @Test fun aSecondBoxWithinTenMinutesWaits() {
    val gate = BoxGateState()
    val t0 = at(22)
    assertTrue(gate.reserve("brainrot", t0))
    gate.closed("brainrot", t0 + 30_000L)
    val soon = t0 + 30_000L + 9 * 60_000L
    assertFalse(gate.canOpen(soon))
    assertEquals(LyingWindows.Outcome.WAIT, decide(LyingWindows.NIGHT, 12.0, soon, boxCanOpen = gate.canOpen(soon)))
    assertFalse(gate.reserve(LyingWindows.NIGHT, soon))
  }

  @Test fun aSecondBoxAfterTenMinutesOpens() {
    val gate = BoxGateState()
    val t0 = at(22)
    assertTrue(gate.reserve(LyingWindows.NIGHT, t0))
    gate.closed(LyingWindows.NIGHT, t0 + 30_000L)
    val later = t0 + 30_000L + LyingWindows.BOX_GAP_MS
    assertTrue(gate.canOpen(later))
    assertTrue(gate.reserve("brainrot", later))
  }

  @Test fun aBoxThatCouldNotOpenFreesTheScreenWithoutAGap() {
    val gate = BoxGateState()
    val t0 = at(22)
    assertTrue(gate.reserve("brainrot", t0))
    gate.release("brainrot")
    assertTrue(gate.canOpen(t0 + 1_000L))
  }

  @Test fun neverOnTop() {
    val gate = BoxGateState()
    val t0 = at(20, 40)
    assertTrue(gate.reserve(LyingWindows.WINDDOWN, t0))
    // Still up a long time later: nothing else opens while it is on screen.
    assertFalse(gate.canOpen(t0 + 60 * 60_000L))
    assertFalse(gate.noteAllowed())
  }
}
