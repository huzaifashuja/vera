package expo.modules.accessibilityreader

import org.json.JSONArray
import org.json.JSONObject

/**
 * How a reel is recognised from its on-screen text: its key (caption, creator, song without app
 * interface text), when a new key means the next reel, and when a reel is one seen a moment ago.
 * Pure logic, unit tested in ReelKeysTest.
 */
object ReelKeys {
  /** Below this similarity the text belongs to another reel. */
  const val SAME_REEL_SIMILARITY = 0.5
  // Interface text is filtered out of the key, so even right after a swipe a reel only changes
  // when most of its caption does (one button appearing must not split it).
  const val AFTER_SWIPE_SIMILARITY = 0.6
  /** A reel this close to one seen in the last REWATCH_MS is the same reel again. */
  const val REWATCH_SIMILARITY = 0.8
  const val REWATCH_MS = 10 * 60_000L
  const val RECENT_KEYS = 5

  private val PROGRESS_RE = Regex("\\d+\\s*(minutes?|seconds?|min|sec)\\b", RegexOption.IGNORE_CASE)

  /** What identifies a reel: its caption, creator and song, without the app's interface text, timers or counters. */
  fun keyOf(texts: List<String>): Set<String> =
    texts.filter { t ->
      t.length >= 4 && !VideoText.isChrome(t) &&
        !PROGRESS_RE.containsMatchIn(t) &&
        t.count { it.isDigit() } * 3 < t.length
    }.toSet()

  /** Jaccard similarity of two keys. */
  fun similarity(a: Set<String>, b: Set<String>): Double {
    val inter = a.count { it in b }
    val union = a.size + b.size - inter
    return if (union == 0) 1.0 else inter.toDouble() / union
  }

  /**
   * Whether [key] starts a new reel. [current] is the open reel's key (null when none is open).
   * Only interface text on screen (an empty key) after a swipe is the next reel still loading;
   * without a swipe it changes nothing.
   */
  fun isNewReel(key: Set<String>, current: Set<String>?, recentSwipe: Boolean): Boolean {
    if (current == null) return true
    if (key.isEmpty()) return recentSwipe && current.isNotEmpty()
    if (current.isEmpty()) return true
    // Without a swipe, more text around the same caption (the caption loading line by line, the
    // comments opening) is the same reel. Splitting it would leave two short pieces, each one
    // under the watch threshold, so a reel watched for seconds was stored as skimmed.
    if (!recentSwipe && key.containsAll(current)) return false
    return similarity(key, current) < (if (recentSwipe) AFTER_SWIPE_SIMILARITY else SAME_REEL_SIMILARITY)
  }

  /** How long after a swipe a reel can still be loading its caption. */
  const val LOADING_MS = 4_000L

  /**
   * True when [key] is the caption of the open reel finishing loading rather than the next reel.
   * The open reel was swiped to [ageMs] ago with no swipe since, and so far showed only interface
   * text, or part of the text it shows now. Its start stays the swipe, so the seconds spent
   * loading count as watched.
   */
  fun stillLoading(key: Set<String>, current: Set<String>, startedBySwipe: Boolean, ageMs: Long, swipeSince: Boolean): Boolean {
    if (!startedBySwipe || swipeSince || ageMs > LOADING_MS || key.isEmpty()) return false
    return current.isEmpty() || key.containsAll(current)
  }

  /** The last few reels per app with when they ended. Saved as JSON so a restart keeps it. */
  class RecentList {
    private val byApp = HashMap<String, ArrayDeque<Pair<Set<String>, Long>>>()

    /** True when [key] matches a reel of [app] that ended within REWATCH_MS of [now]. */
    fun seen(app: String, key: Set<String>, now: Long): Boolean {
      if (key.isEmpty()) return false
      val list = byApp[app] ?: return false
      list.removeAll { now - it.second > REWATCH_MS }
      return list.any { (k, _) -> similarity(k, key) >= REWATCH_SIMILARITY }
    }

    fun remember(app: String, key: Set<String>, end: Long) {
      if (key.isEmpty()) return
      val list = byApp.getOrPut(app) { ArrayDeque() }
      list.addLast(key to end)
      while (list.size > RECENT_KEYS) list.removeFirst()
    }

    fun size(app: String): Int = byApp[app]?.size ?: 0

    fun encode(): String {
      val root = JSONObject()
      for ((app, list) in byApp) {
        root.put(app, JSONArray(list.map { (k, t) -> JSONObject().put("k", JSONArray(k.toList())).put("t", t) }))
      }
      return root.toString()
    }

    companion object {
      /** Reads [encode]'s output. Anything unreadable gives an empty list rather than an error. */
      fun decode(json: String?): RecentList {
        val out = RecentList()
        if (json.isNullOrBlank()) return out
        try {
          val root = JSONObject(json)
          for (app in root.keys()) {
            val items = root.getJSONArray(app)
            for (i in 0 until items.length()) {
              val item = items.getJSONObject(i)
              val k = item.getJSONArray("k")
              out.remember(app, (0 until k.length()).map { k.getString(it) }.toSet(), item.getLong("t"))
            }
          }
        } catch (_: Exception) {
          return RecentList()
        }
        return out
      }
    }
  }
}
