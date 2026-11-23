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
}
