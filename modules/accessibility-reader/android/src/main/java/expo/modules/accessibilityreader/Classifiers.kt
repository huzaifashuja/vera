package expo.modules.accessibilityreader

import android.content.Context

/** What a model call returns. Times are in milliseconds. */
data class FlagsOutcome(
  val flags: Pair<Boolean?, Boolean?>?,
  val raw: String?,
  val pBrainrot: Double? = null,
  val pAi: Double? = null,
  /** Time loading the model; 0 when it was already in memory. */
  val loadMs: Long = 0,
  /** Time encoding the screenshot, when the model reports it separately. */
  val encodeMs: Long? = null,
  val inferenceMs: Long = 0,
  val totalMs: Long = 0,
  val backend: String = "",
  val frames: Int = 0,
  /** The model could not run yet (Gemini Nano only runs while Vera is in front): try again later. */
  val deferred: Boolean = false,
  /** Mood, informational, ad, clickbait and shopping, when the model answered them. */
  val content: ContentSignals? = null
)

/**
 * An on-device model that answers the questions the app acts on: brainrot and AI-made, plus the
 * content signals (mood, informational, ad, clickbait, shopping).
 */
interface ReelModel {
  val id: String
  fun modelName(ctx: Context): String
  /** Ready to run now: downloaded, the phone can hold it, and battery is fine. */
  fun available(ctx: Context): Boolean
  fun seesImages(ctx: Context): Boolean
  /** Runs on the model's own thread and always calls [done]. */
  fun submitFlags(ctx: Context, reel: FinishedReel, maxFrames: Int, done: (FlagsOutcome) -> Unit)
  fun unload()
  /** Frees the model before returning. Never call from this model's own thread. */
  fun unloadNow()
}

/**
 * The classifier the user picked on the Capture screen: Gemini Nano on the phone, or Rules on phones
 * that do not have it. Lives in prefs so it works with the app closed.
 */
object Classifiers {
  const val RULES = "rules"
  private const val PREF_SELECTED = "classifier"
  private val models: List<ReelModel> = listOf(NanoClassifier)

  fun selected(ctx: Context): String =
    ServicePrefs.prefs(ctx).getString(PREF_SELECTED, RULES)?.takeIf { it == RULES || model(it) != null } ?: RULES

  /** Reels waiting for the previous classifier keep their instant label. */
  fun setSelected(ctx: Context, id: String) {
    require(id == RULES || model(id) != null) { "Unknown classifier $id" }
    if (selected(ctx) == id) return
    ServicePrefs.prefs(ctx).edit().putString(PREF_SELECTED, id).apply()
    Triage.dropQueued(ctx)
  }

  fun model(id: String): ReelModel? = models.firstOrNull { it.id == id }

  /** The selected model, or null in Rules mode. It may not be downloaded yet. */
  fun active(ctx: Context): ReelModel? = model(selected(ctx))

  /** Called on a model's thread before it runs: two models never fit in memory together. */
  fun unloadOthers(id: String) = models.filter { it.id != id }.forEach { it.unloadNow() }

  /** Label cache keys are per classifier, or one mode would reuse the answers of another. */
  fun scopedKey(ctx: Context, key: String?): String? = key?.let { "${selected(ctx)}:$it" }
}
