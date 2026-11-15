package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The AI-guess guard on the model's answer. */
class ModelAnswerTest {
  @Test fun modelWithoutAnImageCannotGuessAi() {
    assertEquals(false, ModelAnswer.checkedAi(true, modelSeesImages = false, text = "namak men kbhi #foryou"))
  }

  @Test fun aiWithoutAnImageAcceptedWhenTextMentionsAi() {
    assertEquals(true, ModelAnswer.checkedAi(true, false, "Grandma rides a dragon | made with Sora"))
    assertEquals(true, ModelAnswer.checkedAi(true, false, "Lion hugs a baby #aivideo"))
    assertEquals(true, ModelAnswer.checkedAi(true, false, "This was AI generated"))
  }

  @Test fun aiInsideOtherWordsIsNotAMention() {
    assertEquals(false, ModelAnswer.checkedAi(true, false, "Mashallah so beautiful, said the captain"))
  }

  @Test fun modelThatSawAnImageIsTrusted() {
    assertEquals(true, ModelAnswer.checkedAi(true, modelSeesImages = true, text = "a plain caption"))
  }

  @Test fun noAndUnknownPassThrough() {
    assertEquals(false, ModelAnswer.checkedAi(false, false, "anything"))
    assertNull(ModelAnswer.checkedAi(null, false, "anything"))
  }
}
