package expo.modules.accessibilityreader

import java.util.Locale

/**
 * Fast, model-free signals for the two labels we care about first: brainrot and AI-generated.
 * Pure Kotlin (no Android types) so it is unit tested on the computer with real captures.
 *
 * A signal is "strong" when it is close to certain on its own (the app's own AI label, an AI tool
 * watermark, an explicit #brainrot tag). Strong signals decide a label without the model.
 */
object TriageSignals {
  data class Flags(val brainrot: Boolean?, val ai: Boolean?, val reason: String) {
    /** Both labels known: no need to ask the model. */
    val decided: Boolean get() = brainrot != null && ai != null
  }

  /** Labels the apps themselves show on AI content, as exposed to accessibility or burned in. */
  private val PLATFORM_AI = listOf(
    "ai info", "made with ai", "ai-generated", "ai generated", "creator labeled as ai",
    "altered or synthetic content", "synthetic content", "generated with ai", "created with ai",
    "contains ai-generated", "ai label"
  )

  /** Watermarks and tool names that appear on AI video (usually through OCR of the frame). */
  private val AI_TOOLS = listOf(
    "sora", "veo 3", "veo3", "#veo", "kling", "hailuo", "pika labs", "runwayml", "runway gen",
    "midjourney", "dall-e", "dalle", "stable diffusion", "luma dream", "dreamina", "higgsfield",
    "invideo ai", "heygen", "synthesia", "seedance", "minimax"
  )

  private val AI_TAGS = listOf(
    "#ai", "#aiart", "#aivideo", "#aigenerated", "#aiartwork", "#aianimation", "#aicontent",
    "#generativeai", "#artificialintelligence", "#chatgpt", "#aiinfluencer", "#aimodel"
  )

  private val BRAINROT_STRONG = listOf(
    "brainrot", "brain rot", "skibidi", "italian brainrot", "tralalero", "tralala", "bombardiro",
    "tung tung tung sahur", "ballerina cappuccina", "lirili larila", "fanum tax", "gyatt",
    "subway surfers", "minecraft parkour", "family guy funny moments"
  )

  private val BRAINROT_WEAK = listOf(
    "rizz", "sigma", "ohio", "mewing", "npc", "sped up", "speed up", "gooning", "aura farming",
    "sus", "bruh", "💀", "😭", "🗿"
  )

  fun flags(texts: List<String>, ocr: List<String>, dwellMs: Long, framesSeen: Int, cuts: Int): Flags {
    val all = (texts + ocr).joinToString("\n").lowercase(Locale.ROOT)
    val words = " " + all.replace(Regex("[^\\p{L}\\p{N}#@ \\n]"), " ") + " "

    val platformAi = PLATFORM_AI.firstOrNull { all.contains(it) }
    // Tool names count as a watermark in the frame (OCR) or as a hashtag, not as a caption word.
    val ocrWords = " " + ocr.joinToString(" ").lowercase(Locale.ROOT).replace(Regex("[^\\p{L}\\p{N}#@ ]"), " ") + " "
    val toolAi = AI_TOOLS.firstOrNull { containsWord(ocrWords, it) || containsWord(words, "#" + it.removePrefix("#").replace(" ", "")) }
    val tagAi = AI_TAGS.firstOrNull { containsWord(words, it) }
    val ai: Boolean? = when {
      platformAi != null -> true
      toolAi != null -> true
      tagAi != null -> true
      else -> null
    }

    val strongBr = BRAINROT_STRONG.firstOrNull { all.contains(it) }
    val weakHits = BRAINROT_WEAK.count { if (it.any { c -> c.code > 0x7F }) all.contains(it) else containsWord(words, it) }
    // Fast cuts: most consecutive screenshots look different. Needs a few screenshots to mean anything.
    val cutRate = if (framesSeen >= 4) cuts.toDouble() / (framesSeen - 1) else 0.0
    val brainrot: Boolean? = when {
      strongBr != null -> true
      weakHits >= 2 && cutRate >= 0.6 -> true
      weakHits >= 3 -> true
      else -> null
    }

    val reason = listOfNotNull(
      platformAi?.let { "platform:$it" }, toolAi?.let { "tool:$it" }, tagAi?.let { "tag:$it" },
      strongBr?.let { "brainrot:$it" }, if (weakHits > 0) "weak:$weakHits" else null,
      if (cutRate > 0) "cuts:${"%.2f".format(Locale.ROOT, cutRate)}" else null
    ).joinToString(",")

    // An AI clip from a platform label is a confident decision; brainrot stays unknown unless seen.
    return Flags(brainrot = brainrot, ai = ai, reason = reason)
  }

  /**
   * Same reel, same key: the caption, hashtags and song without counts that change between views
   * (likes, comments, timestamps). Used to reuse a label instead of asking the model twice.
   */
  fun contentKey(app: String, content: String): String? {
    val norm = content.lowercase(Locale.ROOT)
      .replace(Regex("[\\d.,]+\\s*[kmb]?\\b"), " ")
      .replace(Regex("\\s+"), " ")
      .trim()
    if (norm.length < 12) return null
    return app + ":" + Integer.toHexString(norm.hashCode()) + ":" + norm.length
  }

  private fun containsWord(words: String, term: String): Boolean {
    val t = term.lowercase(Locale.ROOT)
    return if (t.startsWith("#")) Regex("(^|\\s)" + Regex.escape(t) + "(\\s|$)").containsMatchIn(words)
    else Regex("(^|[^\\p{L}\\p{N}])" + Regex.escape(t) + "([^\\p{L}\\p{N}]|$)").containsMatchIn(words)
  }
}
