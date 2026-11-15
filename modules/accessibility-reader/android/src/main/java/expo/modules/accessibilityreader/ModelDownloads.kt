package expo.modules.accessibilityreader

import java.net.URI

/**
 * Decisions about model downloads. Pure logic, unit tested in ModelDownloadsTest.
 *
 * Links come from the model-url edge function (supabase/functions/model-url), so the APK holds no
 * token and no private link. The one exception is development: a MODEL_URL in .env that points at
 * the dev computer is downloaded directly (the computer's Range server, `npm run model:serve`).
 */
object ModelDownloads {
  /** model-url ids, one per downloaded file (the two SmolVLM2 files). */
  const val ID_SMOL_LM = "smolvlm_lm"
  const val ID_SMOL_MMPROJ = "smolvlm_mmproj"

  private fun hostOf(url: String): String = try {
    URI(url).host.orEmpty().lowercase()
  } catch (_: Exception) {
    ""
  }

  private fun isDrive(url: String): Boolean = hostOf(url).endsWith("google.com")

  /** The dev computer over adb reverse, or the emulator's host. */
  fun isLocal(url: String): Boolean {
    val host = hostOf(url)
    return host == "localhost" || host == "127.0.0.1" || host.startsWith("10.0.2.")
  }

  /**
   * The direct (development) link for one file, or null to ask model-url. Only the dev computer's
   * server is used directly (serve-model.mjs serves the SmolVLM2 files from models/); any other
   * MODEL_URL is ignored, because shipped links come from the edge function.
   */
  fun devUrl(modelUrl: String?, id: String, fileName: String): String? {
    val base = modelUrl?.trim().orEmpty()
    if (base.isEmpty() || !base.startsWith("http://") && !base.startsWith("https://")) return null
    if (!isLocal(base)) return null
    // http://localhost:8000, http://localhost:8000/ and http://localhost:8000/any-file all mean the server.
    val path = try { URI(base).path.orEmpty() } catch (_: Exception) { "" }
    val root = if (path.isEmpty()) base else base.substringBeforeLast('/')
    return "$root/$fileName"
  }

  /** A signed CDN link that stopped working: ask model-url for a fresh one and resume with Range. */
  fun isExpiredLink(code: Int): Boolean = code == 400 || code == 403 || code == 410

  /** A cached link is reused until two minutes before it expires; links without an expiry for six hours. */
  fun linkStillGood(expiresAtMs: Long, fetchedAtMs: Long, nowMs: Long): Boolean =
    if (expiresAtMs > 0) nowMs < expiresAtMs - 2 * 60_000 else nowMs < fetchedAtMs + 6 * 3_600_000

  /** Google Drive answers with an HTML page instead of the file when it refuses a download. */
  fun isWebPage(contentType: String?): Boolean = contentType?.lowercase()?.startsWith("text/html") == true

  fun webPageMessage(url: String): String =
    if (isDrive(url)) "Google Drive did not send the file. It may be over its download limit, so try again later."
    else "The model server sent a web page instead of the file. Please try again later."

  fun refusalMessage(url: String, code: Int): String = when {
    isLocal(url) -> "The computer's model server answered $code. Check that npm run model:serve is running."
    else -> "The download server answered $code. Please try again later."
  }

  /** What the app shows when model-url says no (its error codes). */
  fun linkErrorMessage(code: Int, error: String?): String = when {
    code == 401 -> "Open Sukoon to continue the download."
    error == "not_configured" -> "Downloads for this model are not set up yet."
    else -> "The download service answered $code. Please try again later."
  }
}
