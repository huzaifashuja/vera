package expo.modules.accessibilityreader

import android.graphics.Bitmap
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/**
 * Development mode: classifies reels on the dev computer (Ollama, e.g. on an RTX 5060 8 GB)
 * instead of on the phone. Reached over USB with `adb reverse tcp:11434 tcp:11434`, or a LAN IP.
 * Frames leave the phone only in this mode, only to the configured computer, and only when
 * computer_send_frames is on.
 */
object ComputerClassifier {
  private const val MAX_QUEUE = 8
  private val executor = Executors.newSingleThreadExecutor()
  private val pending = AtomicInteger(0)

  fun canAccept(): Boolean = pending.get() < MAX_QUEUE

  fun submit(cfg: ServicePrefs.ClassifierConfig, reel: FinishedReel, done: (RuleClassifier.Result) -> Unit) {
    pending.incrementAndGet()
    // Encode now: the caller recycles the frames once done() runs.
    val images = if (cfg.computerSendFrames) reel.frames.take(3).mapNotNull { jpegBase64(it) } else emptyList()
    executor.execute {
      val rules = RuleClassifier.classify((reel.texts + reel.ocrTexts).joinToString("\n"), reel.startTs)
      val result = try {
        val r = call(cfg, reel, images)
        if (r != null && r.confidence >= GemmaClassifier.MIN_CONFIDENCE) r else rules
      } catch (e: Exception) {
        Diagnostics.log("computer classifier failed (${cfg.computerUrl}): ${e.message}")
        rules
      } finally {
        pending.decrementAndGet()
      }
      done(result)
    }
  }

  private fun call(cfg: ServicePrefs.ClassifierConfig, reel: FinishedReel, images: List<String>): RuleClassifier.Result? {
    val body = JSONObject()
      .put("model", cfg.computerModel)
      .put("stream", false)
      .put("format", "json")
      .put("options", JSONObject().put("temperature", 0.1))
      .put(
        "messages",
        JSONArray().put(
          JSONObject()
            .put("role", "user")
            .put("content", GemmaClassifier.prompt(reel))
            .apply { if (images.isNotEmpty()) put("images", JSONArray(images)) }
        )
      )

    val conn = (URL(cfg.computerUrl.trimEnd('/') + "/api/chat").openConnection() as HttpURLConnection).apply {
      requestMethod = "POST"
      connectTimeout = 5_000
      readTimeout = 60_000
      doOutput = true
      setRequestProperty("Content-Type", "application/json")
    }
    try {
      conn.outputStream.use { it.write(body.toString().toByteArray()) }
      if (conn.responseCode != 200) throw IllegalStateException("HTTP ${conn.responseCode}")
      val text = conn.inputStream.bufferedReader().use { it.readText() }
      val content = JSONObject(text).optJSONObject("message")?.optString("content").orEmpty()
      return GemmaClassifier.parse(content, "computer:${cfg.computerModel}")
    } finally {
      conn.disconnect()
    }
  }

  private fun jpegBase64(bitmap: Bitmap): String? = try {
    if (bitmap.isRecycled) null else {
      val out = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.JPEG, 70, out)
      Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }
  } catch (_: Exception) {
    null
  }
}
