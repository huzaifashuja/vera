package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SortNoticeTest {
  @Test fun checkpointOpensOnceEnoughWait() {
    assertFalse(SortNotice.checkpointDue(waiting = 19, every = 20, usedToday = 0, maxPerDay = 3))
    assertTrue(SortNotice.checkpointDue(waiting = 20, every = 20, usedToday = 0, maxPerDay = 3))
  }

  @Test fun checkpointRespectsTheDailyCap() {
    assertFalse(SortNotice.checkpointDue(waiting = 40, every = 20, usedToday = 3, maxPerDay = 3))
  }

  @Test fun zeroTurnsTheCheckpointOff() {
    assertFalse(SortNotice.checkpointDue(waiting = 500, every = 0, usedToday = 0, maxPerDay = 3))
  }

  @Test fun statusLineReadsNaturally() {
    assertEquals("Getting ready to sort.", SortProgress.statusLine(SortProgress.Snapshot(true, 0, 0, 0, 0)))
    assertEquals("Every video is sorted.", SortProgress.statusLine(SortProgress.Snapshot(false, 0, 0, 0, 0)))
    assertEquals("Sorting on this phone: 7 of 12", SortProgress.statusLine(SortProgress.Snapshot(false, 12, 7, 3, 1)))
    assertEquals("Sorted 1 video on this phone.", SortProgress.statusLine(SortProgress.Snapshot(false, 1, 1, 0, 0)))
    assertEquals("So far: 3 brainrot, 1 made with AI", SortProgress.foundLine(SortProgress.Snapshot(false, 12, 7, 3, 1)))
    assertEquals("", SortProgress.foundLine(SortProgress.Snapshot(false, 12, 0, 0, 0)))
  }
}
