package expo.modules.accessibilityreader

import java.net.URI

/** Decisions about model download responses. Pure logic, unit tested in ModelDownloadsTest. */
object ModelDownloads {
  private fun hostOf(url: String): String = try {
    URI(url).host.orEmpty().lowercase()
  } catch (_: Exception) {
    ""
  }

  private fun isHuggingFace(url: String): Boolean {
    val host = hostOf(url)
    return host == "huggingface.co" || host.endsWith(".huggingface.co")
  }

  private fun isDrive(url: String): Boolean = hostOf(url).endsWith("google.com")

  /** The header to send, or null. A token only ever goes to Hugging Face over https. */
  fun authorizationFor(url: String, token: String?): String? =
    if (!token.isNullOrBlank() && url.startsWith("https://") && isHuggingFace(url)) "Bearer $token" else null

  /** Google Drive answers with an HTML page instead of the file when it refuses a download. */
  fun isWebPage(contentType: String?): Boolean = contentType?.lowercase()?.startsWith("text/html") == true

  fun webPageMessage(url: String): String =
    if (isDrive(url)) "Google Drive did not send the file. It may be over its download limit, so try again later."
    else "The model server sent a web page instead of the file. Check the model URL in .env."

  fun refusalMessage(url: String, code: Int): String = when {
    (code == 401 || code == 403) && isHuggingFace(url) ->
      "Hugging Face refused the download ($code). Accept the Gemma license on the model page and check GEMMA_DOWNLOAD_TOKEN in .env."
    else -> "The model server answered $code. Check the model URL in .env."
  }
}
