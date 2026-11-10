package expo.modules.accessibilityreader

/**
 * Current focus: every video gets only two labels, AI-generated (yes or no) and brainrot (yes or no).
 * Everything else is "other".
 *
 * While this is true, the earlier topic categories (food, fitness, ...) and the other tones
 * (low mood, outrage, hard news, comparison, uplifting, distress) are switched off. Their code is
 * kept as it was; set this to false to bring all of it back. Note that the heavy-topics (distress)
 * check-in also depends on those tones and is off while this is true.
 */
object Labels {
  const val FOCUS_TWO_LABELS = true

  const val OTHER = "other"

  /**
   * A video that counts toward the brainrot level: labelled brainrot, or AI-generated. AI-made
   * clips count as brainrot in this app. Each video counts once, even when both are true.
   */
  fun isRot(tone: String, ai: Boolean?): Boolean = tone == "brainrot" || ai == true
}
