package expo.modules.accessibilityreader

/**
 * The one gate both check-in boxes go through (BrainrotBox and LyingBox), so they never collide:
 *  - never on top: a box never opens while another is on screen (or reserved to open);
 *  - a 10 minute gap: after either box closes, no box opens for BOX_GAP_MS. The waiting check-in
 *    is tried again on the next finished video after the gap (WellbeingWatch);
 *  - the day lying note is only a notification, so it only waits while a box is on screen.
 * Which goes first on the same video is WellbeingWatch's order (LyingWindows.lyingFirst).
 * Pure state, unit tested; [BoxGate] is the service's instance, with logging.
 */
class BoxGateState(private val gapMs: Long = LyingWindows.BOX_GAP_MS) {
  /** The box on screen or about to open ("brainrot", "in_bed" or "winddown"), else null. */
  var open: String? = null
    private set
  var lastClosedTs: Long = 0L
    private set

  val onScreen: Boolean get() = open != null

  /** No box on screen, and none closed in the last gap. */
  fun canOpen(now: Long): Boolean = open == null && (lastClosedTs <= 0L || now - lastClosedTs >= gapMs)

  /** Claims the screen for [kind]. False (and nothing changes) when a box may not open now. */
  fun reserve(kind: String, now: Long): Boolean {
    if (!canOpen(now)) return false
    open = kind
    return true
  }

  /** The box could not open after all: frees the screen without starting the gap. */
  fun release(kind: String) {
    if (open == kind) open = null
  }

  /** The box closed (a button, leaving the feed, the service stopping): the gap starts now. */
  fun closed(kind: String, now: Long) {
    if (open == kind) {
      open = null
      lastClosedTs = now
    }
  }

  /** The day lying note never goes out while a box is on screen. */
  fun noteAllowed(): Boolean = open == null
}

object BoxGate {
  private val state = BoxGateState()

  val onScreen: Boolean @Synchronized get() = state.onScreen

  @Synchronized
  fun canOpen(now: Long = System.currentTimeMillis()): Boolean = state.canOpen(now)

  @Synchronized
  fun noteAllowed(): Boolean = state.noteAllowed()

  @Synchronized
  fun reserve(kind: String, now: Long = System.currentTimeMillis()): Boolean {
    val ok = state.reserve(kind, now)
    Diagnostics.log(
      if (ok) "box gate: $kind may open"
      else "box gate: $kind waits (${state.open?.let { "$it on screen" } ?: "closed ${(now - state.lastClosedTs) / 1000}s ago"})"
    )
    return ok
  }

  @Synchronized
  fun release(kind: String) {
    if (state.open == kind) Diagnostics.log("box gate: $kind did not open, screen free")
    state.release(kind)
  }

  @Synchronized
  fun closed(kind: String, now: Long = System.currentTimeMillis()) {
    if (state.open == kind) Diagnostics.log("box gate: $kind closed, next box after 10 min")
    state.closed(kind, now)
  }
}
