package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.ln

class SmolScoringTest {
  @Test fun twoCandidatesBecomeAProbability() {
    val p = SmolScoring.candidateProb(listOf(" Yes" to ln(0.6), " No" to ln(0.2), "Maybe" to ln(0.1)), "yes", "no")
    assertEquals(0.75, p!!, 1e-6)
  }

  @Test fun aFirstTokenCountsForTheWordItBegins() {
    val p = SmolScoring.candidateProb(listOf("Me" to ln(0.8), "Real" to ln(0.2)), "meme", "real")
    assertEquals(0.8, p!!, 1e-6)
  }

  @Test fun bestMatchingTokenIsUsed() {
    val p = SmolScoring.candidateProb(listOf("yes" to ln(0.5), " Yes" to ln(0.1), "no" to ln(0.5)), "yes", "no")
    assertEquals(0.5, p!!, 1e-6)
  }

  @Test fun onlyOneCandidateSeenIsNearCertain() {
    val p = SmolScoring.candidateProb(listOf("yes" to -1.0), "yes", "no")
    assertTrue(p!! > 0.999)
  }

  @Test fun neitherCandidateMeansNoAnswer() {
    assertNull(SmolScoring.candidateProb(listOf("Maybe" to -0.1, " " to -0.2), "yes", "no"))
  }

  @Test fun twoQuestionModeUsesBrainrotAndAi() {
    val d = SmolScoring.decide("two", mapOf("brainrot" to 0.81, "ai" to 0.12))
    assertEquals(true, d.brainrot)
    assertEquals(false, d.ai)
    assertEquals("brainrot=0.81 ai=0.12", d.raw)
  }

  @Test fun sixQuestionModeAveragesMemeAndClickbait() {
    val d = SmolScoring.decide(
      "six",
      mapOf(
        "v_meme" to 0.0, "v_clickbait" to 0.2,
        "v_overlay_text" to 1.0, "v_faces" to 1.0, "ai" to 0.9
      )
    )
    assertEquals(0.1, d.pBrainrot!!, 1e-6)
    assertEquals(false, d.brainrot)
    assertEquals(true, d.ai)
  }

  @Test fun sixQuestionModeAsksAboutAi() {
    val features = SmolScoring.questions("six").map { it.feature }
    assertEquals(5, features.size)
    assertTrue("ai" in features)
    assertFalse("brainrot" in features)
    assertFalse("v_shortform" in features)
    assertFalse("v_low_effort" in features)
  }

  @Test fun unknownAnswersStayUnknown() {
    val d = SmolScoring.decide("two", mapOf("brainrot" to null, "ai" to 0.7))
    assertNull(d.brainrot)
    assertNotNull(d.ai)
  }

  @Test fun brainrotCountsFromPointThreeFive() {
    assertEquals(true, SmolScoring.decide("two", mapOf("brainrot" to 0.35, "ai" to 0.1)).brainrot)
    assertEquals(false, SmolScoring.decide("two", mapOf("brainrot" to 0.34, "ai" to 0.1)).brainrot)
  }

  @Test fun aiCountsFromPointFourFive() {
    assertEquals(true, SmolScoring.decide("two", mapOf("brainrot" to 0.1, "ai" to 0.45)).ai)
    assertEquals(false, SmolScoring.decide("two", mapOf("brainrot" to 0.1, "ai" to 0.44)).ai)
  }

  @Test fun thresholdsCanBeChanged() {
    val d = SmolScoring.decide("two", mapOf("brainrot" to 0.4, "ai" to 0.4), brainrotThreshold = 0.5, aiThreshold = 0.3)
    assertEquals(false, d.brainrot)
    assertEquals(true, d.ai)
  }

  @Test fun smolVlmGetsUpToThreeScreenshots() {
    assertEquals(3, SmolScoring.imagesToSend(maxFrames = 3, available = 3))
    assertEquals(1, SmolScoring.imagesToSend(maxFrames = 1, available = 2))
    assertEquals(2, SmolScoring.imagesToSend(maxFrames = 3, available = 2))
    assertEquals(0, SmolScoring.imagesToSend(maxFrames = 3, available = 0))
    assertEquals(0, SmolScoring.imagesToSend(maxFrames = 0, available = 3))
  }

  @Test fun promptPutsTextAfterTheQuestion() {
    val q = SmolScoring.questions("two").first()
    assertEquals("${q.question}\n\nOn-screen text: caption", SmolScoring.prompt(q, "caption"))
  }
}
