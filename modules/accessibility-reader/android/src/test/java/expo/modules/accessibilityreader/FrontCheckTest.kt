package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Test

class FrontCheckTest {
  private val ignored = setOf("com.android.systemui", "com.samsung.android.honeyboard", "com.resumepoc.app")

  @Test fun theTargetAppInFrontIsHere() {
    assertEquals(FrontCheck.Verdict.HERE, FrontCheck.verdict("com.instagram.android", "instagram", ignored))
    assertEquals(FrontCheck.Verdict.HERE, FrontCheck.verdict("com.zhiliaoapp.musically.go", "tiktok", ignored))
  }

  @Test fun shadeKeyboardAndOwnOverlaysAreIgnored() {
    for (pkg in ignored) assertEquals(FrontCheck.Verdict.IGNORE, FrontCheck.verdict(pkg, "youtube", ignored))
  }

  @Test fun anotherAppOrUnknownIsElsewhere() {
    assertEquals(FrontCheck.Verdict.ELSEWHERE, FrontCheck.verdict("com.meezan.mobile", "instagram", ignored))
    assertEquals(FrontCheck.Verdict.ELSEWHERE, FrontCheck.verdict("com.google.android.youtube", "instagram", ignored))
    assertEquals(FrontCheck.Verdict.ELSEWHERE, FrontCheck.verdict(null, "instagram", ignored))
  }

  @Test fun leavesOnlyAfterTwoChecksInARow() {
    val (first, misses) = FrontCheck.shouldLeave(FrontCheck.Verdict.ELSEWHERE, 0)
    assertEquals(false, first)
    assertEquals(true, FrontCheck.shouldLeave(FrontCheck.Verdict.ELSEWHERE, misses).first)
  }

  @Test fun comingBackResetsTheCount() {
    assertEquals(false to 0, FrontCheck.shouldLeave(FrontCheck.Verdict.HERE, 1))
  }

  @Test fun theShadeNeitherCountsNorResets() {
    assertEquals(false to 1, FrontCheck.shouldLeave(FrontCheck.Verdict.IGNORE, 1))
  }
}
