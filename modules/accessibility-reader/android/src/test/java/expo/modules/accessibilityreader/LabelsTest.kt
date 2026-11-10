package expo.modules.accessibilityreader

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** What counts toward the brainrot level and its box. */
class LabelsTest {
  @Test fun brainrotCounts() = assertTrue(Labels.isRot("brainrot", null))

  @Test fun aiMadeCountsAsBrainrot() = assertTrue(Labels.isRot("neutral", true))

  @Test fun bothCountOnce() = assertTrue(Labels.isRot("brainrot", true))

  @Test fun ordinaryVideoDoesNotCount() {
    assertFalse(Labels.isRot("neutral", false))
    assertFalse(Labels.isRot("neutral", null))
  }
}
