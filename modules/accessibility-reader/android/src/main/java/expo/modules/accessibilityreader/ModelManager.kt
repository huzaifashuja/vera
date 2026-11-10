package expo.modules.accessibilityreader

import android.app.ActivityManager
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.StatFs
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Downloads model packs to filesDir/models: Gemma 3n (one .task file) and SmolVLM2 (two GGUF files).
 * - Resumes with HTTP Range after any break (Wi-Fi drop, app killed, phone restarted).
 * - On a network error it waits and retries with backoff, and retries at once when a network returns.
 * - Checks free space first, and honours Wi-Fi only (except for the dev computer over adb reverse).
 * - Files are checked when they finish (size, file type, and SHA-256 when one is configured).
 * URLs and the Gemma token come from .env through setConfig.
 */
object ModelManager {
  const val GEMMA = "gemma"
  const val SMOLVLM = "smolvlm"
  val PACKS = listOf(SMOLVLM, GEMMA)

  private const val GEMMA_FILE = "gemma-3n-e2b.task"
  private const val MIN_GEMMA_BYTES = 500L * 1024 * 1024
  private const val MIN_RAM_GB = 5.2 // "6 GB" phones report about 5.5 GB
  private const val SPACE_MARGIN = 300L * 1024 * 1024
  private val BACKOFF_MS = longArrayOf(5_000, 15_000, 30_000, 60_000, 120_000, 300_000)

  private const val PREF_GEMMA_URL = "model_url"

  const val SMOL_LM_FILE = "SmolVLM2-2.2B-Instruct-Q8_0.gguf"
  const val SMOL_MMPROJ_FILE = "SmolVLM2-2.2B-Instruct-mmproj-F16.gguf"
  private const val SMOL_LM_BYTES = 1_927_931_072L
  private const val SMOL_MMPROJ_BYTES = 872_300_704L

  private data class Artifact(
    val fileName: String,
    val url: String,
    /** 0 when unknown until the server answers. */
    val expectedBytes: Long,
    val minBytes: Long,
    val sha256: String? = null,
    val magic: String? = null,
    val token: String? = null
  )

  /** Download state of one pack. */
  private class PackState {
    val running = AtomicBoolean(false)
    val pauseRequested = AtomicBoolean(false)
    @Volatile var waitingForNetwork = false
    @Volatile var attempt = 0
    var retryRunnable: Runnable? = null
    var networkCallback: ConnectivityManager.NetworkCallback? = null
  }

  private val states = ConcurrentHashMap<String, PackState>()
  private fun state(pack: String) = states.getOrPut(pack) { PackState() }

  private val executor = Executors.newCachedThreadPool()
  private val handler = Handler(Looper.getMainLooper())

  @Volatile var listener: ((Map<String, Any?>) -> Unit)? = null

  private fun prefWanted(pack: String) = "model_wanted_$pack"
  private fun prefWifi(pack: String) = "model_wifi_only_$pack"
  private fun prefError(pack: String) = "model_error_$pack"
  private fun prefTotal(file: String) = "model_total_$file"

  private fun modelsDir(ctx: Context) = File(ctx.filesDir, "models")
  private fun target(ctx: Context, a: Artifact) = File(modelsDir(ctx), a.fileName)
  private fun part(ctx: Context, a: Artifact) = File(modelsDir(ctx), "${a.fileName}.part")

  private fun artifacts(ctx: Context, pack: String): List<Artifact> {
    val p = ServicePrefs.prefs(ctx)
    fun str(key: String) = p.getString(key, "")?.trim().orEmpty()
    return when (pack) {
      GEMMA -> listOf(
        Artifact(
          fileName = fileName(ctx),
          url = str(PREF_GEMMA_URL),
          expectedBytes = 0,
          minBytes = MIN_GEMMA_BYTES,
          token = str("gemma_download_token").ifBlank { null }
        )
      )
      SMOLVLM -> listOf(
        Artifact(SMOL_LM_FILE, str("smolvlm_lm_url"), SMOL_LM_BYTES, SMOL_LM_BYTES, str("smolvlm_lm_sha256").ifBlank { null }, "GGUF"),
        Artifact(SMOL_MMPROJ_FILE, str("smolvlm_mmproj_url"), SMOL_MMPROJ_BYTES, SMOL_MMPROJ_BYTES, str("smolvlm_mmproj_sha256").ifBlank { null }, "GGUF")
      )
      else -> throw IllegalArgumentException("Unknown model pack $pack")
    }
  }

  /**
   * The Gemma file name and its needs come from .env (MODEL_FILE, MODEL_VISION, MODEL_MIN_RAM_GB)
   * through setConfig, so switching between Gemma 3n (vision, 3 GB) and a small text model such as
   * Gemma 3 1B (0.5 GB) needs no code change.
   */
  fun modelFile(ctx: Context) = File(modelsDir(ctx), fileName(ctx))

  fun smolModelFile(ctx: Context) = File(modelsDir(ctx), SMOL_LM_FILE)
  fun smolMmprojFile(ctx: Context) = File(modelsDir(ctx), SMOL_MMPROJ_FILE)

  fun fileName(ctx: Context): String =
    ServicePrefs.prefs(ctx).getString("model_file", GEMMA_FILE)?.takeIf { it.endsWith(".task") || it.endsWith(".litertlm") } ?: GEMMA_FILE

  /** Short name stored with each label, e.g. "gemma3n" or "gemma3-1b". */
  fun modelName(ctx: Context): String {
    val f = fileName(ctx).lowercase()
    return when {
      "3n" in f -> "gemma3n"
      "1b" in f -> "gemma3-1b"
      else -> f.substringBefore('.')
    }
  }

  /** The Gemma model can read images (Gemma 3n). Small text models cannot. */
  fun vision(ctx: Context): Boolean = ServicePrefs.prefs(ctx).getBoolean("model_vision", true)

  fun ramGb(ctx: Context): Double {
    val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    val info = ActivityManager.MemoryInfo()
    am.getMemoryInfo(info)
    return Math.round(info.totalMem / 1e8) / 10.0
  }

  fun isSupported(ctx: Context, pack: String = GEMMA): Boolean = when (pack) {
    // CPU features before loading the library: an unsupported phone never touches llama.cpp code.
    SMOLVLM -> ramGb(ctx) >= MIN_RAM_GB && "arm64-v8a" in Build.SUPPORTED_ABIS &&
      CpuFeatures.llamaBuildSupported && SmolVlmNative.libraryLoaded
    else -> ramGb(ctx) >= ServicePrefs.prefs(ctx).getFloat("model_min_ram_gb", MIN_RAM_GB.toFloat()).toDouble()
  }

  private fun isComplete(ctx: Context, a: Artifact): Boolean {
    val f = target(ctx, a)
    return f.exists() && f.length() >= a.minBytes
  }

  fun isReady(ctx: Context, pack: String = GEMMA): Boolean = artifacts(ctx, pack).all { isComplete(ctx, it) }

  private fun packTotal(ctx: Context, list: List<Artifact>): Long {
    val prefs = ServicePrefs.prefs(ctx)
    return list.sumOf { a ->
      when {
        a.expectedBytes > 0 -> a.expectedBytes
        isComplete(ctx, a) -> target(ctx, a).length()
        else -> prefs.getLong(prefTotal(a.fileName), 0L)
      }
    }
  }

  private fun packBytes(ctx: Context, list: List<Artifact>): Long =
    list.sumOf { a -> if (isComplete(ctx, a)) target(ctx, a).length() else part(ctx, a).length() }

  fun status(ctx: Context, pack: String = GEMMA): Map<String, Any?> {
    val prefs = ServicePrefs.prefs(ctx)
    val list = artifacts(ctx, pack)
    val st = state(pack)
    val error = prefs.getString(prefError(pack), null)
    val anyPartial = list.any { part(ctx, it).exists() || isComplete(ctx, it) }
    val value = when {
      isReady(ctx, pack) -> "ready"
      !isSupported(ctx, pack) -> "unsupported"
      st.running.get() -> "downloading"
      st.waitingForNetwork -> "waiting"
      error != null -> "error"
      anyPartial -> "paused"
      else -> "absent"
    }
    return mapOf(
      "pack" to pack,
      "state" to value,
      "bytes" to packBytes(ctx, list).toDouble(),
      "total" to packTotal(ctx, list).toDouble(),
      "error" to if (value == "error" || value == "waiting") error else null,
      "ramGb" to ramGb(ctx)
    )
  }

  /** Starts or resumes. Remembers the request so it continues after the app restarts. */
  fun download(ctx: Context, pack: String, wifiOnly: Boolean) {
    val app = ctx.applicationContext
    ServicePrefs.prefs(app).edit()
      .putBoolean(prefWifi(pack), wifiOnly)
      .putBoolean(prefWanted(pack), true)
      .apply()
    val st = state(pack)
    st.pauseRequested.set(false)
    st.attempt = 0
    start(app, pack)
  }

  /** Called when the app or the service starts: picks up interrupted downloads. */
  fun resumeIfWanted(ctx: Context) {
    val app = ctx.applicationContext
    for (pack in PACKS) {
      if (ServicePrefs.prefs(app).getBoolean(prefWanted(pack), false) && !isReady(app, pack)) start(app, pack)
    }
  }

  fun pause(ctx: Context, pack: String) {
    state(pack).pauseRequested.set(true)
    ServicePrefs.prefs(ctx).edit().putBoolean(prefWanted(pack), false).apply()
    cancelRetry(ctx, pack)
    emit(ctx, pack)
  }

  fun delete(ctx: Context, pack: String) {
    pause(ctx, pack)
    Classifiers.model(pack)?.unload()
    if (Classifiers.selected(ctx) == pack) Classifiers.setSelected(ctx, Classifiers.RULES)
    executor.execute {
      val list = artifacts(ctx, pack)
      list.forEach { target(ctx, it).delete(); part(ctx, it).delete() }
      ServicePrefs.prefs(ctx).edit().apply {
        list.forEach { remove(prefTotal(it.fileName)) }
        remove(prefError(pack))
      }.apply()
      emit(ctx, pack)
    }
  }

  fun deleteAll(ctx: Context) = PACKS.forEach { delete(ctx, it) }

  private fun start(app: Context, pack: String) {
    val st = state(pack)
    if (isReady(app, pack) || !isSupported(app, pack) || !st.running.compareAndSet(false, true)) return
    cancelRetry(app, pack)
    setError(app, pack, null)
    val list = artifacts(app, pack)
    val missingUrl = list.any { it.url.isEmpty() && !isComplete(app, it) }
    if (missingUrl) {
      st.running.set(false)
      setError(app, pack, "No download link is set for this model. Check the model URLs in .env and rebuild.")
      ServicePrefs.prefs(app).edit().putBoolean(prefWanted(pack), false).apply()
      emit(app, pack)
      return
    }
    val wifiOnly = ServicePrefs.prefs(app).getBoolean(prefWifi(pack), true)
    emit(app, pack)
    executor.execute {
      // Keeps the CPU and Wi-Fi awake while the user is in another app or the screen is off.
      // The accessibility service keeps the process alive; these keep it from dozing mid-download.
      val locks = DownloadLocks.acquire(app, pack)
      try {
        for (a in list) {
          if (st.pauseRequested.get()) break
          if (!isComplete(app, a)) run(app, pack, list, a, wifiOnly)
        }
        st.attempt = 0
      } catch (e: NetworkWait) {
        setError(app, pack, e.message)
        scheduleRetry(app, pack, immediateOnNetwork = true, backoff = false)
      } catch (e: IOException) {
        // Wi-Fi drop, timeout, server stopped: keep the partial file and retry.
        Diagnostics.log("model download interrupted ($pack): ${e.message}")
        setError(app, pack, "Connection lost. It continues by itself when the connection is back.")
        scheduleRetry(app, pack, immediateOnNetwork = true, backoff = true)
      } catch (e: Exception) {
        // Not worth retrying automatically (refused, no space, wrong file): show it.
        setError(app, pack, e.message ?: e.javaClass.simpleName)
        ServicePrefs.prefs(app).edit().putBoolean(prefWanted(pack), false).apply()
        Diagnostics.log("model download failed ($pack): ${e.message}")
      } finally {
        locks.release()
        st.running.set(false)
        emit(app, pack)
      }
    }
  }

  private class NetworkWait(message: String) : Exception(message)

  private fun run(ctx: Context, pack: String, list: List<Artifact>, a: Artifact, wifiOnly: Boolean) {
    val st = state(pack)
    val host = Uri.parse(a.url).host.orEmpty()
    val local = host == "localhost" || host == "127.0.0.1" || host.startsWith("10.0.2.")
    if (!local && !hasNetwork(ctx)) throw NetworkWait("No connection. It continues by itself when you are back online.")
    if (wifiOnly && !local && !onUnmeteredNetwork(ctx)) {
      throw NetworkWait("Waiting for Wi-Fi. Connect to Wi-Fi or allow mobile data.")
    }

    val partFile = part(ctx, a)
    partFile.parentFile?.mkdirs()
    val existing = if (partFile.exists()) partFile.length() else 0L

    val conn = (URL(a.url).openConnection() as HttpURLConnection).apply {
      connectTimeout = 15_000
      readTimeout = 30_000
      if (existing > 0) setRequestProperty("Range", "bytes=$existing-")
      ModelDownloads.authorizationFor(a.url, a.token)?.let { setRequestProperty("Authorization", it) }
    }
    try {
      val code = conn.responseCode
      val knownTotal = if (a.expectedBytes > 0) a.expectedBytes else ServicePrefs.prefs(ctx).getLong(prefTotal(a.fileName), 0L)
      if (code == 416 && knownTotal > 0 && existing == knownTotal) {
        finish(ctx, pack, a, partFile)
        return
      }
      val resumed = code == HttpURLConnection.HTTP_PARTIAL
      if (code != HttpURLConnection.HTTP_OK && !resumed) throw IllegalStateException(ModelDownloads.refusalMessage(a.url, code))
      // A web page instead of the file (Drive's quota or warning page). The partial file is kept.
      if (ModelDownloads.isWebPage(conn.contentType)) throw IllegalStateException(ModelDownloads.webPageMessage(a.url))

      val startAt = if (resumed) existing else 0L
      val length = conn.contentLengthLong
      val total = if (length > 0) startAt + length else 0L
      ServicePrefs.prefs(ctx).edit().putLong(prefTotal(a.fileName), total).apply()

      // Room for what is left of this file and the files after it.
      if (length > 0) {
        val later = list.dropWhile { it !== a }.drop(1).filter { !isComplete(ctx, it) }
          .sumOf { (it.expectedBytes - part(ctx, it).length()).coerceAtLeast(0L) }
        val need = length + later + SPACE_MARGIN
        val free = StatFs(ctx.filesDir.absolutePath).availableBytes
        if (free < need) {
          throw IllegalStateException("Not enough space. Free up about ${"%.1f".format((need - free) / 1e9)} GB and try again.")
        }
      }

      val others = list.filter { it !== a }.sumOf { if (isComplete(ctx, it)) target(ctx, it).length() else part(ctx, it).length() }
      val packTotal = packTotal(ctx, list)
      var written = startAt
      var lastEmit = 0L
      conn.inputStream.use { input ->
        FileOutputStream(partFile, resumed).use { out ->
          val buf = ByteArray(256 * 1024)
          while (true) {
            if (st.pauseRequested.get()) {
              Diagnostics.log("model download paused at $written ($pack)")
              return
            }
            val n = input.read(buf)
            if (n < 0) break
            out.write(buf, 0, n)
            written += n
            val now = System.currentTimeMillis()
            if (now - lastEmit > 500) {
              lastEmit = now
              emit(ctx, pack, others + written, packTotal)
            }
          }
        }
      }

      if (total > 0 && written < total) throw IOException("Download ended early ($written of $total bytes)")
      finish(ctx, pack, a, partFile)
    } finally {
      conn.disconnect()
    }
  }

  private fun finish(ctx: Context, pack: String, a: Artifact, partFile: File) {
    val problem = when {
      partFile.length() < a.minBytes -> "The file is too small to be the model. Check the model URL in .env."
      a.magic != null && !hasMagic(partFile, a.magic) -> "The downloaded file is not a model file. Check the model URL in .env."
      a.sha256 != null && !sha256(partFile).equals(a.sha256, ignoreCase = true) -> "The downloaded file is damaged. Please try again."
      else -> null
    }
    if (problem != null) {
      partFile.delete()
      throw IllegalStateException(problem)
    }
    val file = target(ctx, a)
    file.delete()
    if (!partFile.renameTo(file)) throw IllegalStateException("Could not move the model into place.")
    if (isReady(ctx, pack)) ServicePrefs.prefs(ctx).edit().putBoolean(prefWanted(pack), false).apply()
    Diagnostics.log("model file ready ${a.fileName} ${file.length()} bytes")
  }

  private fun hasMagic(file: File, magic: String): Boolean {
    val want = magic.toByteArray(Charsets.US_ASCII)
    val got = ByteArray(want.size)
    FileInputStream(file).use { if (it.read(got) != want.size) return false }
    return got.contentEquals(want)
  }

  private fun sha256(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    FileInputStream(file).use { input ->
      val buf = ByteArray(1024 * 1024)
      while (true) {
        val n = input.read(buf)
        if (n < 0) break
        digest.update(buf, 0, n)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  // ---- retry and network watching ------------------------------------------------------------

  private fun scheduleRetry(ctx: Context, pack: String, immediateOnNetwork: Boolean, backoff: Boolean) {
    val st = state(pack)
    if (st.pauseRequested.get()) return
    st.waitingForNetwork = true
    handler.post {
      if (immediateOnNetwork) watchNetwork(ctx, pack)
      if (backoff) {
        val delay = BACKOFF_MS[minOf(st.attempt, BACKOFF_MS.size - 1)]
        st.attempt += 1
        val r = Runnable { retryNow(ctx, pack) }
        st.retryRunnable = r
        handler.postDelayed(r, delay)
      }
    }
  }

  private fun retryNow(ctx: Context, pack: String) {
    val st = state(pack)
    if (st.pauseRequested.get()) return
    st.waitingForNetwork = false
    start(ctx, pack)
  }

  private fun watchNetwork(ctx: Context, pack: String) {
    val st = state(pack)
    if (st.networkCallback != null) return
    val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    val cb = object : ConnectivityManager.NetworkCallback() {
      override fun onAvailable(network: Network) {
        handler.postDelayed({ retryNow(ctx, pack) }, 2_000)
      }
      override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
        if (caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) && st.waitingForNetwork) {
          handler.post { retryNow(ctx, pack) }
        }
      }
    }
    try {
      cm.registerDefaultNetworkCallback(cb)
      st.networkCallback = cb
    } catch (e: Exception) {
      Diagnostics.log("network callback failed: ${e.message}")
    }
  }

  private fun cancelRetry(ctx: Context, pack: String) {
    val st = state(pack)
    st.waitingForNetwork = false
    handler.post {
      st.retryRunnable?.let { handler.removeCallbacks(it) }
      st.retryRunnable = null
      st.networkCallback?.let {
        try {
          (ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager).unregisterNetworkCallback(it)
        } catch (_: Exception) {
        }
      }
      st.networkCallback = null
    }
  }

  private fun hasNetwork(ctx: Context): Boolean {
    val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
    return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
  }

  private fun onUnmeteredNetwork(ctx: Context): Boolean {
    val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
    return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
  }

  private fun setError(ctx: Context, pack: String, error: String?) {
    ServicePrefs.prefs(ctx).edit().apply {
      if (error == null) remove(prefError(pack)) else putString(prefError(pack), error)
    }.apply()
  }

  private fun emit(ctx: Context, pack: String, bytes: Long? = null, total: Long? = null) {
    val l = listener ?: return
    val s = status(ctx, pack).toMutableMap()
    if (bytes != null) {
      s["state"] = "downloading"
      s["bytes"] = bytes.toDouble()
      s["total"] = (total ?: 0L).toDouble()
    }
    handler.post { l(s) }
  }
}
