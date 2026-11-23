package expo.modules.accessibilityreader

import java.util.Calendar
import java.util.Locale

/**
 * Keyword/hashtag fallback classifier. Gives every video its instant label, and is the only
 * classifier in Rules mode or until SmolVLM2 is downloaded and can run.
 */
object RuleClassifier {
  data class Result(
    val category: String,
    val confidence: Double,
    val model: String = "rules",
    /** How the video tends to leave the viewer feeling. See [Tones]. */
    val tone: String = Tones.NEUTRAL,
    /** AI-generated: true, false, or null when unknown. */
    val ai: Boolean? = null,
    /** Which triage gate decided the labels: glance, cache, signals, model, rules, ad, not_video. */
    val triage: String = "rules",
    /** For building a dataset: the fast signals found, the model's raw answer and its time. */
    val signals: String? = null,
    val modelRaw: String? = null,
    val modelMs: Long? = null,
    /** Mood, informational, ad, clickbait and shopping (see [ContentSignals]). */
    val content: ContentSignals = ContentSignals.UNKNOWN
  )

  private val rules: Map<String, List<String>> = linkedMapOf(
    "smoking_vaping" to listOf(
      "vape", "vaping", "cigarette", "cigarettes", "smoking", "shisha", "hookah", "nicotine",
      "تدخين", "شيشة"
    ),
    "food_nutrition" to listOf(
      "recipe", "food", "foodie", "eat", "eating", "mukbang", "burger", "pizza", "dessert", "cake",
      "cooking", "meal", "snack", "calorie", "calories", "protein", "diet", "restaurant",
      "chocolate", "fries", "shawarma", "breakfast", "dinner", "lunch",
      "وصفة", "اكل", "أكل", "طبخ"
    ),
    "fitness_movement" to listOf(
      "workout", "gym", "fitness", "exercise", "running", "run", "yoga", "pilates", "squat",
      "cardio", "steps", "walk", "walking", "training", "hiit", "stretch", "stretching",
      "رياضة", "تمارين", "تمرين"
    ),
    "motivational_educational" to listOf(
      "learn", "tips", "how to", "motivation", "study", "explained", "tutorial", "productivity",
      "mindset", "lesson", "science", "history", "facts", "habit", "habits",
      "hadith", "islamic", "quran", "dua", "bayan", "mufti", "molana", "maulana", "حدیث", "قرآن"
    ),
    "passive_entertainment" to listOf(
      "funny", "prank", "meme", "memes", "comedy", "lol", "challenge", "dance", "trend",
      "vlog", "gaming", "reaction", "edit", "fyp", "song", "songs", "music", "lyrics", "movie", "film",
      "drama", "episode", "season", "bollywood", "lollywood", "bigg boss", "celebrity", "actor", "actress",
      "gaana", "ost"
    ),
    "other" to listOf("sponsored", "package", "booking", "price", "offer", "sale", "new model", "launch")
  )

  private val patterns: Map<String, List<Regex>> = rules.mapValues { (_, words) ->
    words.map { w ->
      if (w.contains(' ') || w.any { it.code > 0x7F }) Regex(Regex.escape(w))
      else Regex("(^|[^a-z])#?${Regex.escape(w)}([^a-z]|$)")
    }
  }

  fun classify(text: String, startTs: Long): Result {
    val lower = text.lowercase(Locale.ROOT)
    // Focus mode: no topic categories; the only tone is brainrot (decided by triage and the model).
    if (Labels.FOCUS_TWO_LABELS) return Result(Labels.OTHER, 0.5, tone = Tones.NEUTRAL)
    var best: String? = null
    var bestHits = 0
    for ((category, regexes) in patterns) {
      val hits = regexes.count { it.containsMatchIn(lower) }
      if (hits > bestHits) {
        best = category
        bestHits = hits
      }
    }

    // Time of day is not a topic: late-night viewing is tracked separately (late-night check-in,
    // usage stats), so a comedy clip at 1am stays passive_entertainment.
    val tone = Tones.fromText(lower)
    if (best != null) {
      return Result(best, minOf(0.9, 0.5 + 0.1 * bestHits), tone = tone)
    }
    return Result("other", 0.3, tone = tone)
  }
}
