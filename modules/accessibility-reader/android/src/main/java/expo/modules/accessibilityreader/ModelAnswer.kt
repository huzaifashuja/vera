package expo.modules.accessibilityreader

/** Reading the on-device model's two-flag answer. Pure logic, unit tested in ModelAnswerTest. */
object ModelAnswer {
  private val FLAG_RE = Regex("(brainrot|ai)\\W{0,4}(yes|no|true|false|1|0)\\b", RegexOption.IGNORE_CASE)

  /** Text that at least talks about AI, so a text-only model's ai=yes has something to go on. */
  private val AI_MENTION = Regex(
    "\\b(ai|a\\.i\\.|ai\\w*video|ai\\w*art|aigenerated|artificial|generated|sora|veo|kling|midjourney|runway|hailuo|pika)\\b",
    RegexOption.IGNORE_CASE
  )

  /**
   * Reads "brainrot=no ai=yes", "Brainrot: 1", or JSON like {"brainrot":0,"ai":1}.
   * Returns (brainrot, ai), either null when missing, or null when neither flag is there.
   */
  fun parseFlags(answer: String): Pair<Boolean?, Boolean?>? {
    val found = HashMap<String, Boolean>()
    for (m in FLAG_RE.findAll(answer)) {
      val key = m.groupValues[1].lowercase()
      if (key in found) continue
      val v = m.groupValues[2].lowercase()
      found[key] = v == "yes" || v == "true" || v == "1"
    }
    if (found.isEmpty()) return null
    return found["brainrot"] to found["ai"]
  }

  /**
   * A model that cannot see the video can only guess that it is AI-made, unless the text says so
   * (seen on the phone: a plain Urdu caption marked ai=yes). Such a guess becomes false.
   */
  fun checkedAi(modelAi: Boolean?, modelSeesImages: Boolean, text: String): Boolean? =
    if (modelAi == true && !modelSeesImages && !AI_MENTION.containsMatchIn(text)) false else modelAi
}
