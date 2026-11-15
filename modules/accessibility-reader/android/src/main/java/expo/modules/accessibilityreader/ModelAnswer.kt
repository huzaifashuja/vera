package expo.modules.accessibilityreader

/** Checks on the on-device model's answer. Pure logic, unit tested in ModelAnswerTest. */
object ModelAnswer {
  /** Text that at least talks about AI, so a model's text-only ai=yes has something to go on. */
  private val AI_MENTION = Regex(
    "\\b(ai|a\\.i\\.|ai\\w*video|ai\\w*art|aigenerated|artificial|generated|sora|veo|kling|midjourney|runway|hailuo|pika)\\b",
    RegexOption.IGNORE_CASE
  )

  /**
   * A model that cannot see the video can only guess that it is AI-made, unless the text says so
   * (seen on the phone: a plain Urdu caption marked ai=yes). Such a guess becomes false.
   */
  fun checkedAi(modelAi: Boolean?, modelSeesImages: Boolean, text: String): Boolean? =
    if (modelAi == true && !modelSeesImages && !AI_MENTION.containsMatchIn(text)) false else modelAi
}
