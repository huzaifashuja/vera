package expo.modules.accessibilityreader

/**
 * Is the user still in the app a capture session belongs to? The service only receives events from
 * Instagram, YouTube and TikTok (packageNames filter), so it cannot see another app opening. While a
 * session runs, the service asks which window is in front about once a second instead. Pure logic,
 * unit tested in FrontCheckTest.
 */
object FrontCheck {
  /** Checks a different app must be in front in a row before the session ends (about 2 s). */
  const val LEAVE_AFTER = 2

  enum class Verdict { HERE, IGNORE, ELSEWHERE }

  /**
   * [front] is the package of the window in front, or null when Android does not say. The
   * notification shade, a keyboard and Sukoon's own overlays (badge, brainrot box) are ignored:
   * the user has not left the feed.
   */
  fun verdict(front: String?, app: String, ignored: Set<String>): Verdict = when {
    front != null && ServicePrefs.APP_BY_PACKAGE[front] == app -> Verdict.HERE
    front != null && front in ignored -> Verdict.IGNORE
    else -> Verdict.ELSEWHERE
  }

  /** Updates the count of checks in a row that found another app; true when the session should end. */
  fun shouldLeave(verdict: Verdict, misses: Int): Pair<Boolean, Int> = when (verdict) {
    Verdict.HERE -> false to 0
    Verdict.IGNORE -> false to misses
    Verdict.ELSEWHERE -> (misses + 1 >= LEAVE_AFTER) to (misses + 1)
  }
}
