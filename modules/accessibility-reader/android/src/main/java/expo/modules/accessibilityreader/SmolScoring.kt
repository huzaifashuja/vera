package expo.modules.accessibilityreader

import kotlin.math.exp

/**
 * Turns SmolVLM2's next-token probabilities into the app's two flags. Pure logic, unit tested in
 * SmolScoringTest. Ported from tools/model-eval/smol_eval.py so the app scores the way the evals did.
 */
object SmolScoring {
  /** [yes] is the answer that counts toward the feature, [no] the other one. */
  data class Question(val feature: String, val question: String, val yes: String, val no: String)

  const val BRAINROT = "brainrot"
  const val AI = "ai"

  private val TWO = listOf(
    Question(BRAINROT, "Is this video brainrot: absurd, low-effort meme content made only to keep people scrolling? Answer yes or no.", "yes", "no"),
    Question(AI, "Does this look AI-generated (made by an AI image or video tool) rather than filmed? Answer yes or no.", "yes", "no")
  )

  /** The first four are averaged into the brainrot score. The other two only describe the frame. */
  private val VISUAL = listOf(
    Question("v_shortform", "Is this from a short-form social video or a documentary? Answer with one word.", "short", "documentary"),
    Question("v_low_effort", "Does this look like low-effort viral content or substantive content? Answer with one word.", "low", "substantive"),
    Question("v_meme", "Is this a meme or a real scene? Answer with one word.", "meme", "real"),
    Question("v_clickbait", "Is this clickbait or informative? Answer with one word.", "clickbait", "informative"),
    Question("v_overlay_text", "Is there large text overlaid on this image? Answer yes or no.", "yes", "no"),
    Question("v_faces", "Does this show a human face prominently? Answer yes or no.", "yes", "no")
  )
  private val ROT_FEATURES = setOf("v_shortform", "v_low_effort", "v_meme", "v_clickbait")

  const val SIX = "six"

  /** Default cut-offs on P(yes). Lower than 0.5 on purpose: missing brainrot costs more than a false alarm. */
  const val BRAINROT_THRESHOLD = 0.35
  const val AI_THRESHOLD = 0.45

  /** SmolVLM2 always gets exactly one screenshot, the best frame, whatever MODEL_FRAMES says. */
  const val MAX_IMAGES = 1

  fun imagesToSend(maxFrames: Int, available: Int): Int = minOf(MAX_IMAGES, maxFrames, available).coerceAtLeast(0)

  fun questions(mode: String): List<Question> =
    if (mode == SIX) VISUAL + TWO.first { it.feature == AI } else TWO

  fun prompt(question: Question, text: String): String = "${question.question}\n\nOn-screen text: $text"

  /** P(yes) among the two candidates, from the first answer token's log probabilities. */
  fun candidateProb(top: List<Pair<String, Double>>, yes: String, no: String): Double? {
    fun best(word: String): Double? = top
      .filter { (token, _) -> token.isNotBlank() && word.startsWith(token.trim().lowercase()) }
      .maxOfOrNull { it.second }

    val a = best(yes)
    val b = best(no)
    if (a == null && b == null) return null
    val x = a ?: -30.0
    val y = b ?: -30.0
    val m = maxOf(x, y)
    return exp(x - m) / (exp(x - m) + exp(y - m))
  }

  data class Decision(val brainrot: Boolean?, val ai: Boolean?, val pBrainrot: Double?, val pAi: Double?, val raw: String)

  fun decide(
    mode: String,
    probs: Map<String, Double?>,
    brainrotThreshold: Double = BRAINROT_THRESHOLD,
    aiThreshold: Double = AI_THRESHOLD
  ): Decision {
    val pBrainrot = if (mode == SIX) {
      val rot = probs.filterKeys { it in ROT_FEATURES }.values.filterNotNull()
      if (rot.isEmpty()) null else rot.average()
    } else {
      probs[BRAINROT]
    }
    val pAi = probs[AI]
    val raw = (listOf(BRAINROT to pBrainrot) + probs.filterKeys { it != BRAINROT }.toList())
      .joinToString(" ") { (k, v) -> "$k=${v?.let { "%.2f".format(it) } ?: "?"}" }
    return Decision(pBrainrot?.let { it >= brainrotThreshold }, pAi?.let { it >= aiThreshold }, pBrainrot, pAi, raw)
  }
}
