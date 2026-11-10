package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The answer formats Gemma produced on the phone, and the AI-guess guard. */
class ModelAnswerTest {
  @Test fun shippedPromptFormat() {
    assertEquals(false to false, ModelAnswer.parseFlags("brainrot=no ai=no\n"))
    assertEquals(true to false, ModelAnswer.parseFlags("brainrot=yes ai=no"))
    assertEquals(false to true, ModelAnswer.parseFlags("brainrot=no ai=yes\n"))
  }

  @Test fun answerWithOnlyOneFlag() {
    // Gemma 3 1B sometimes stops after the first flag.
    assertEquals(true to null, ModelAnswer.parseFlags("brainrot=yes\n"))
  }

  @Test fun otherFormatsTheModelsUsed() {
    assertEquals(true to null, ModelAnswer.parseFlags("Brainrot=1\n"))
    assertEquals(true to true, ModelAnswer.parseFlags("Brainrot=1\nai=1\n"))
    assertEquals(false to true, ModelAnswer.parseFlags("```json {\"brainrot\":0,\"ai\":1}```"))
    assertEquals(false to false, ModelAnswer.parseFlags("Brainrot: false, AI: false"))
  }

  @Test fun firstValueOfAFlagWins() {
    assertEquals(false to false, ModelAnswer.parseFlags("brainrot=no ai=no brainrot=yes"))
  }

  @Test fun ramblingWithoutFlagsIsNoAnswer() {
    assertNull(ModelAnswer.parseFlags("Okay! Let's analyze your text:"))
    assertNull(ModelAnswer.parseFlags("No."))
    assertNull(ModelAnswer.parseFlags(""))
  }

  @Test fun textOnlyModelCannotGuessAi() {
    assertEquals(false, ModelAnswer.checkedAi(true, modelSeesImages = false, text = "namak men kbhi #foryou"))
  }

  @Test fun textOnlyModelAiAcceptedWhenTextMentionsAi() {
    assertEquals(true, ModelAnswer.checkedAi(true, false, "Grandma rides a dragon | made with Sora"))
    assertEquals(true, ModelAnswer.checkedAi(true, false, "Lion hugs a baby #aivideo"))
    assertEquals(true, ModelAnswer.checkedAi(true, false, "This was AI generated"))
  }

  @Test fun aiInsideOtherWordsIsNotAMention() {
    assertEquals(false, ModelAnswer.checkedAi(true, false, "Mashallah so beautiful, said the captain"))
  }

  @Test fun modelThatSeesImagesIsTrusted() {
    assertEquals(true, ModelAnswer.checkedAi(true, modelSeesImages = true, text = "a plain caption"))
  }

  @Test fun noAndUnknownPassThrough() {
    assertEquals(false, ModelAnswer.checkedAi(false, false, "anything"))
    assertNull(ModelAnswer.checkedAi(null, false, "anything"))
  }
}
