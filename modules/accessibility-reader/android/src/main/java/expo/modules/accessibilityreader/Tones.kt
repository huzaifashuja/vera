package expo.modules.accessibilityreader

import java.util.Locale

/**
 * Tone: how a video tends to leave the viewer feeling, separate from its topic (category).
 * A comedy clip can be neutral or brainrot; a fitness clip can be uplifting or comparison.
 *
 * brainrot    fast, absurd, low-effort meme loops (skibidi, sped-up edits, split-screen clips)
 * low_mood    sad, lonely, heartbreak, hopeless content
 * distress    self-harm, suicide or eating-disorder content (handled with a single gentle check-in)
 * rage_bait   outrage, drama, fights, "exposed" content made to anger
 * doom_news   war, disasters, crashes, alarming breaking news
 * comparison  luxury flexing, body checks, "what I eat in a day", unrealistic glow-ups
 * uplifting   wholesome, kind, calm, genuinely encouraging content
 * neutral     none of the above
 */
object Tones {
  const val NEUTRAL = "neutral"
  val ALL = listOf("brainrot", "low_mood", "distress", "rage_bait", "doom_news", "comparison", "uplifting", NEUTRAL)

  private val words: Map<String, List<String>> = linkedMapOf(
    "distress" to listOf(
      "suicide", "suicidal", "kill myself", "self harm", "self-harm", "selfharm", "want to die", "end it all",
      "pro ana", "proana", "thinspo", "انتحار", "ايذاء النفس"
    ),
    "brainrot" to listOf(
      "brainrot", "brain rot", "skibidi", "rizz", "gyatt", "sigma", "ohio", "mewing", "fanum", "npc",
      "tralalero", "bombardiro", "italian brainrot", "sped up", "subway surfers", "funny moments"
    ),
    "low_mood" to listOf(
      "sad", "depressed", "depression", "lonely", "loneliness", "crying", "heartbreak", "heartbroken",
      "no one cares", "nobody cares", "broken", "empty inside", "grief", "breakup", "sad edit", "tired of everything",
      "حزين", "حزن", "وحدة", "مكسور"
    ),
    "rage_bait" to listOf(
      "rage", "outrage", "fight", "fights", "drama", "exposed", "beef", "karen", "caught on camera", "freakout",
      "meltdown", "destroyed", "argument", "disrespect", "فضيحة", "خناقة"
    ),
    "doom_news" to listOf(
      "breaking news", "war", "missile", "explosion", "earthquake", "disaster", "crash", "killed", "attack",
      "recession", "layoffs", "collapse", "world war", "عاجل", "الحرب", "انفجار"
    ),
    "comparison" to listOf(
      "what i eat in a day", "glow up", "glowup", "body check", "luxury", "millionaire", "rich life", "supercar",
      "lifestyle", "flex", "abs", "transformation", "before and after", "skinny", "perfect body", "billionaire"
    ),
    "uplifting" to listOf(
      "wholesome", "kindness", "faith in humanity", "gratitude", "grateful", "peaceful", "calm", "healing",
      "good news", "proud of you", "you got this", "acts of kindness"
    )
  )

  private val patterns: Map<String, List<Regex>> = words.mapValues { (_, list) ->
    list.map { w ->
      if (w.contains(' ') || w.any { it.code > 0x7F }) Regex(Regex.escape(w))
      else Regex("(^|[^a-z])#?${Regex.escape(w)}([^a-z]|$)")
    }
  }

  /** Keyword tone for already-lowercased text. Any distress match wins, otherwise the most hits. */
  fun fromText(lower: String): String {
    // Focus mode: only brainrot is labelled, and triage (TriageSignals) owns that decision.
    if (Labels.FOCUS_TWO_LABELS) return NEUTRAL
    val text = lower.lowercase(Locale.ROOT)
    if (patterns.getValue("distress").any { it.containsMatchIn(text) }) return "distress"
    var best = NEUTRAL
    var bestHits = 0
    for ((tone, regexes) in patterns) {
      if (tone == "distress") continue
      val hits = regexes.count { it.containsMatchIn(text) }
      if (hits > bestHits) {
        best = tone
        bestHits = hits
      }
    }
    return best
  }

  fun normalise(raw: String?): String = if (raw != null && raw in ALL) raw else NEUTRAL
}
