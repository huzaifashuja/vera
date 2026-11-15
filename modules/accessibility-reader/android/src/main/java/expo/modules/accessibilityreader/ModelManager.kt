package expo.modules.accessibilityreader

import android.app.ActivityManager
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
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
import org.json.JSONObject

/**
 * Downloads the SmolVLM2 model pack (two GGUF files) to filesDir/models.
 * - Resumes with HTTP Range after any break (Wi-Fi drop, app killed, phone restarted).
 * - On a network error it waits and retries with backoff, and retries at once when a network returns.
 * - Checks free space first, and honours Wi-Fi only (except for the dev computer over adb reverse).
 * - Files are checked when they finish (size, file type, and SHA-256 when one is configured).
 * Links come from the model-url edge function with the signed-in user's access token (pushed from JS
 * through setConfig), so the APK holds no download token and no private link. A signed link that
 * expires mid-download (403, 410 or 400) is asked for again and the file resumes with Range.
 * Development: a MODEL_URL in .env that points at the dev computer (npm run model:serve) is used directly.
 */
object ModelManager {
  const val SMOLVLM = "smolvlm"
  val PACKS = listOf(SMOLVLM)

  private const val MIN_RAM_GB = 5.2 // "6 GB" phones report about 5.5 GB
  private const val SPACE_MARGIN = 300L * 1024 * 1024
  private val BACKOFF_MS = longArrayOf(5_000, 15_000, 30_000, 60_000, 120_000, 300_000)

  /** Development only: the dev computer's model server (MODEL_URL). */
  private const val PREF_DEV_URL = "model_url"

  const val SMOL_LM_FILE = "SmolVLM2-2.2B-Instruct-Q8_0.gguf"
  const val SMOL_MMPROJ_FILE = "SmolVLM2-2.2B-Instruct-mmproj-F16.gguf"
  private const val SMOL_LM_BYTES = 1_927_931_072L
  private const val SMOL_MMPROJ_BYTES = 872_300_704L

  private data class Artifact(
    val fileName: String,
    /** The model-url id (ModelDownloads.ID_*). */
    val linkId: String,
    /** Development link from MODEL_URL, or empty to ask model-url. */
    val devUrl: String,
    /** 0 when unknown until the server answers. */
    val expectedBytes: Long,
    val minBytes: Long,
    val sha256: String? = null,
    val magic: String? = null
  )

  /** A link from model-url, kept in memory only until shortly before it expires. */
  private data class Link(val url: String, val expiresAtMs: Long, val fetchedAtMs: Long)
  private val links = ConcurrentHashMap<String, Link>()

  /** model-url said the sign-in has expired: the download waits until JS pushes a fresh token. */
  private class NeedsApp(message: String) : Exception(message)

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
    val modelUrl = str(PREF_DEV_URL)
    fun dev(id: String, file: String) = ModelDownloads.devUrl(modelUrl, id, file).orEmpty()
    return when (pack) {
      SMOLVLM -> listOf(
        Artifact(
          SMOL_LM_FILE, ModelDownloads.ID_SMOL_LM, dev(ModelDownloads.ID_SMOL_LM, SMOL_LM_FILE),
          SMOL_LM_BYTES, SMOL_LM_BYTES, str("smolvlm_lm_sha256").ifBlank { null }, "GGUF"
        ),
        Artifact(
          SMOL_MMPROJ_FILE, ModelDownloads.ID_SMOL_MMPROJ, dev(ModelDownloads.ID_SMOL_MMPROJ, SMOL_MMPROJ_FILE),
          SMOL_MMPROJ_BYTES, SMOL_MMPROJ_BYTES, str("smolvlm_mmproj_sha256").ifBlank { null }, "GGUF"
        )
      )
      else -> throw IllegalArgumentException("Unknown model pack $pack")
    }
  }

  fun smolModelFile(ctx: Context) = File(modelsDir(ctx), SMOL_LM_FILE)
  fun smolMmprojFile(ctx: Context) = File(modelsDir(ctx), SMOL_MMPROJ_FILE)

  fun ramGb(ctx: Context): Double {
    val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    val info = ActivityManager.MemoryInfo()
    am.getMemoryInfo(info)
    return Math.round(info.totalMem / 1e8) / 10.0
  }

  fun isSupported(ctx: Context, pack: String = SMOLVLM): Boolean = when (pack) {
    // CPU features before loading the library: an unsupported phone never touches llama.cpp code.
    SMOLVLM -> ramGb(ctx) >= MIN_RAM_GB && "arm64-v8a" in Build.SUPPORTED_ABIS &&
      CpuFeatures.llamaBuildSupported && SmolVlmNative.libraryLoaded
    else -> false
  }

  private fun isComplete(ctx: Context, a: Artifact): Boolean {
    val f = target(ctx, a)
    return f.exists() && f.length() >= a.minBytes
  }

  fun isReady(ctx: Context, pack: String = SMOLVLM): Boolean = artifacts(ctx, pack).all { isComplete(ctx, it) }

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

  fun status(ctx: Context, pack: String = SMOLVLM): Map<String, Any?> {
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
    removeOldModels(app)
    for (pack in PACKS) {
      if (ServicePrefs.prefs(app).getBoolean(prefWanted(pack), false) && !isReady(app, pack)) start(app, pack)
    }
  }

  /** Earlier builds could download other model files (.task, .litertlm). They are no longer used. */
  private val oldModelsRemoved = AtomicBoolean(false)

  private fun removeOldModels(ctx: Context) {
    if (!oldModelsRemoved.compareAndSet(false, true)) return
    executor.execute {
      val known = PACKS.flatMap { artifacts(ctx, it) }.flatMap { listOf(it.fileName, "${it.fileName}.part") }.toSet()
      modelsDir(ctx).listFiles()?.filter { f ->
        f.isFile && f.name !in known && (f.name.contains(".task") || f.name.contains(".litertlm"))
      }?.forEach { f ->
        if (f.delete()) Diagnostics.log("removed old model file ${f.name}")
      }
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
    val missingUrl = list.any { it.devUrl.isEmpty() && !isComplete(app, it) } && !cloudConfigured(app)
    if (missingUrl) {
      st.running.set(false)
      setError(app, pack, "This build has no download service. Set SUPABASE_URL and SUPABASE_ANON_KEY in .env and rebuild.")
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
      } catch (e: NeedsApp) {
        // Still wanted: onAuthChanged resumes it as soon as the app pushes a fresh sign-in.
        setError(app, pack, e.message)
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

  // ---- links from the model-url edge function ------------------------------------------------

  private fun cloudConfigured(ctx: Context): Boolean {
    val p = ServicePrefs.prefs(ctx)
    return !p.getString("cloud_url", "").isNullOrBlank() && !p.getString("cloud_anon_key", "").isNullOrBlank()
  }

  /** The JS side pushed a new access token (sign-in, refresh): resume downloads that waited for it. */
  fun onAuthChanged(ctx: Context) {
    val app = ctx.applicationContext
    if (ServicePrefs.prefs(app).getString("cloud_access_token", "").isNullOrBlank()) return
    resumeIfWanted(app)
  }

  /** A download link for [a]: the dev link, a cached signed link, or a fresh one from model-url. */
  private fun linkFor(ctx: Context, a: Artifact, fresh: Boolean): String {
    if (a.devUrl.isNotEmpty()) return a.devUrl
    val now = System.currentTimeMillis()
    if (!fresh) links[a.linkId]?.let { if (ModelDownloads.linkStillGood(it.expiresAtMs, it.fetchedAtMs, now)) return it.url }
    links.remove(a.linkId)
    val p = ServicePrefs.prefs(ctx)
    val base = p.getString("cloud_url", "")?.trim()?.trimEnd('/').orEmpty()
    val anon = p.getString("cloud_anon_key", "").orEmpty()
    val token = p.getString("cloud_access_token", "").orEmpty()
    if (base.isEmpty() || anon.isEmpty()) {
      throw IllegalStateException("This build has no download service. Set SUPABASE_URL and SUPABASE_ANON_KEY in .env and rebuild.")
    }
    if (token.isEmpty()) throw NeedsApp(ModelDownloads.linkErrorMessage(401, null))

    val conn = (URL("$base/functions/v1/model-url").openConnection() as HttpURLConnection).apply {
      requestMethod = "POST"
      connectTimeout = 15_000
      readTimeout = 20_000
      doOutput = true
      setRequestProperty("Content-Type", "application/json")
      setRequestProperty("apikey", anon)
      setRequestProperty("Authorization", "Bearer $token")
    }
    try {
      conn.outputStream.use { it.write(JSONObject().put("model", a.linkId).toString().toByteArray()) }
      val code = conn.responseCode
      val body = (if (code in 200..299) conn.inputStream else conn.errorStream)
        ?.bufferedReader()?.use { it.readText() }.orEmpty()
      val json = try { JSONObject(body) } catch (_: Exception) { JSONObject() }
      if (code == 401) throw NeedsApp(ModelDownloads.linkErrorMessage(401, null))
      // 5xx from the gateway or the file host: worth retrying with backoff.
      if (code >= 500 && json.optString("error") != "not_configured") throw IOException("model-url answered $code")
      if (code !in 200..299) throw IllegalStateException(ModelDownloads.linkErrorMessage(code, json.optString("error")))
      val url = json.optString("url")
      if (!url.startsWith("https://")) throw IOException("model-url sent no link")
      links[a.linkId] = Link(url, json.optLong("expiresAt", 0L), now)
      if (a.expectedBytes == 0L) {
        val size = json.optLong("size", 0L)
        if (size > 0) p.edit().putLong(prefTotal(a.fileName), size).apply()
      }
      return url
    } finally {
      conn.disconnect()
    }
  }

  private fun run(ctx: Context, pack: String, list: List<Artifact>, a: Artifact, wifiOnly: Boolean) {
    val local = a.devUrl.isNotEmpty() && ModelDownloads.isLocal(a.devUrl)
    if (!local && !hasNetwork(ctx)) throw NetworkWait("No connection. It continues by itself when you are back online.")
    if (wifiOnly && !local && !onUnmeteredNetwork(ctx)) {
      throw NetworkWait("Waiting for Wi-Fi. Connect to Wi-Fi or allow mobile data.")
    }
    // A signed link can expire between asking and resuming: one fresh link is asked for, then Range resumes.
    var url = linkFor(ctx, a, fresh = false)
    var conn = open(ctx, a, url)
    val firstCode = try {
      conn.responseCode
    } catch (e: IOException) {
      conn.disconnect()
      throw e
    }
    if (a.devUrl.isEmpty() && ModelDownloads.isExpiredLink(firstCode)) {
      Diagnostics.log("model link expired (${a.linkId}), asking again")
      conn.disconnect()
      url = linkFor(ctx, a, fresh = true)
      conn = open(ctx, a, url)
    }
    transfer(ctx, pack, list, a, url, conn)
  }

  private fun open(ctx: Context, a: Artifact, url: String): HttpURLConnection {
    val partFile = part(ctx, a)
    partFile.parentFile?.mkdirs()
    val existing = if (partFile.exists()) partFile.length() else 0L
    return (URL(url).openConnection() as HttpURLConnection).apply {
      connectTimeout = 15_000
      readTimeout = 30_000
      if (existing > 0) setRequestProperty("Range", "bytes=$existing-")
    }
  }

  private fun transfer(ctx: Context, pack: String, list: List<Artifact>, a: Artifact, url: String, conn: HttpURLConnection) {
    val st = state(pack)
    val partFile = part(ctx, a)
    val existing = if (partFile.exists()) partFile.length() else 0L
    try {
      val code = conn.responseCode
      val knownTotal = if (a.expectedBytes > 0) a.expectedBytes else ServicePrefs.prefs(ctx).getLong(prefTotal(a.fileName), 0L)
      if (code == 416 && knownTotal > 0 && existing == knownTotal) {
        finish(ctx, pack, a, partFile)
        return
      }
      val resumed = code == HttpURLConnection.HTTP_PARTIAL
      if (code != HttpURLConnection.HTTP_OK && !resumed) throw IllegalStateException(ModelDownloads.refusalMessage(url, code))
      // A web page instead of the file (Drive's quota or warning page). The partial file is kept.
      if (ModelDownloads.isWebPage(conn.contentType)) throw IllegalStateException(ModelDownloads.webPageMessage(url))

      val startAt = if (resumed) existing else 0L
      val length = conn.contentLengthLong
      val total = if (length > 0) startAt + length else 0L
      if (total > 0) ServicePrefs.prefs(ctx).edit().putLong(prefTotal(a.fileName), total).apply()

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
