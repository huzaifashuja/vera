package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NanoPromptTest {
  @Test fun readsTheTwoLines() {
    assertEquals(NanoPrompt.Answer(true, false), NanoPrompt.parse("BRAINROT: yes\nAI: no"))
    assertEquals(NanoPrompt.Answer(false, true), NanoPrompt.parse("brainrot: No\nai: Yes"))
  }

  @Test fun toleratesExtraWordsAndSpacing() {
    assertEquals(NanoPrompt.Answer(true, true), NanoPrompt.parse("Sure.\nBrain rot - yes\n AI = yes."))
  }

  @Test fun missingAnswersStayUnknown() {
    assertEquals(NanoPrompt.Answer(null, null), NanoPrompt.parse("I cannot tell."))
    assertEquals(NanoPrompt.Answer(true, null), NanoPrompt.parse("BRAINROT: yes"))
  }

  @Test fun aiInsideAWordIsNotAnAnswer() {
    // "explain: no" must not read as the AI line.
    assertEquals(null, NanoPrompt.parse("explain: no").ai)
  }

  @Test fun promptMentionsTheImageOnlyWhenThereIsOne() {
    assertTrue(NanoPrompt.build("cat video", hasImage = true).contains("screenshot"))
    assertFalse(NanoPrompt.build("cat video", hasImage = false).contains("screenshot"))
  }

  @Test fun quotesInTheVideoTextCannotBreakThePrompt() {
    assertFalse(NanoPrompt.build("say \"hi\"", hasImage = false).contains("\"hi\""))
  }

  @Test fun readsTheContentLines() {
    val a = NanoPrompt.parse("BRAINROT: no\nAI: no\nMOOD: Positive\nINFO: yes\nAD: no\nCLICKBAIT: no\nSHOPPING: yes")
    assertEquals(false, a.brainrot)
    assertEquals(false, a.ai)
    assertEquals(
      ContentSignals("positive", informational = true, ad = false, clickbait = false, shopping = true),
      a.content
    )
  }

  @Test fun contentLinesTolerateSpacing() {
    val a = NanoPrompt.parse("Click bait - yes\n ad = yes\nmood: negative")
    assertEquals(true, a.content.clickbait)
    assertEquals(true, a.content.ad)
    assertEquals("negative", a.content.sentiment)
  }

  @Test fun adInsideAWordIsNotAnAnswer() {
    // "read: no" and "download: yes" must not read as the AD line.
    assertEquals(null, NanoPrompt.parse("read: no\ndownload: yes").content.ad)
  }

  @Test fun oldTwoLineAnswersLeaveContentUnknown() {
    assertEquals(ContentSignals.UNKNOWN, NanoPrompt.parse("BRAINROT: yes\nAI: no").content)
  }

  @Test fun promptAsksAllSevenQuestions() {
    val p = NanoPrompt.build("cat video", hasImage = false)
    for (name in listOf("BRAINROT:", "AI:", "MOOD:", "INFO:", "AD:", "CLICKBAIT:", "SHOPPING:")) {
      assertTrue(name, p.contains(name))
    }
  }
}
