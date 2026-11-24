package expo.modules.accessibilityreader

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import java.io.File

/**
 * The screenshots of videos waiting for Gemini Nano, kept until Vera is opened.
 *
 * Gemini Nano only runs while Vera is in front (an AICore rule), and videos finish while another
 * app is, so their call is deferred (Triage). Without this, the pass when Vera opens would have
 * the text only. The best frames are saved as small JPEGs in Vera's private no-backup storage:
 * no other app can read them and they are never in a cloud backup. One folder per stored row,
 * deleted as soon as the model is done with that row, when the row is settled on its rules label,
 * on Delete captured data, and after [MAX_AGE_MS] at the latest. Nothing here ever leaves the phone.
 */
object FrameStash {
  /** Rows older than this are settled on their rules label (NativeStore.takePending). */
  const val MAX_AGE_MS = 24 * 60 * 60_000L
  private const val QUALITY = 80
  private const val DIR = "pending-frames"

  private fun root(ctx: Context) = File(ctx.noBackupFilesDir, DIR)

  private fun dir(ctx: Context, id: Long) = File(root(ctx), id.toString())

  private fun files(ctx: Context, id: Long): List<File> =
    dir(ctx, id).listFiles { f -> f.name.endsWith(".jpg") }
      ?.sortedBy { it.name.substringBefore('.').toIntOrNull() ?: Int.MAX_VALUE }
      .orEmpty()

  fun has(ctx: Context, id: Long): Boolean = files(ctx, id).isNotEmpty()

  /**
   * Saves [frames] (best first) for row [id], unless it has saved frames already (a video deferred
   * a second time keeps its first set). Returns how many were saved. Never throws; the caller
   * still owns and recycles the bitmaps.
   */
  fun save(ctx: Context, id: Long, frames: List<Bitmap>): Int {
    if (frames.isEmpty() || has(ctx, id)) return 0
    val d = dir(ctx, id)
    return try {
      if (!d.isDirectory && !d.mkdirs()) return 0
      var saved = 0
      frames.forEachIndexed { i, bitmap ->
        if (bitmap.isRecycled) return@forEachIndexed
        val tmp = File(d, "$i.jpg.tmp")
        tmp.outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, QUALITY, it) }
        // Renamed when complete, so a crash mid-write never leaves a half image to be read later.
        if (tmp.renameTo(File(d, "$i.jpg"))) saved++ else tmp.delete()
      }
      saved
    } catch (e: Exception) {
      Diagnostics.log("frame stash save failed: ${e.message}")
      delete(ctx, id)
      0
    }
  }

  /** Up to [max] saved frames for row [id], best first. The caller recycles them. */
  fun load(ctx: Context, id: Long, max: Int): List<Bitmap> =
    try {
      files(ctx, id).take(max.coerceAtLeast(0)).mapNotNull { BitmapFactory.decodeFile(it.path) }
    } catch (e: Exception) {
      Diagnostics.log("frame stash load failed: ${e.message}")
      emptyList()
    }

  fun delete(ctx: Context, id: Long) {
    try {
      dir(ctx, id).deleteRecursively()
    } catch (_: Exception) {
    }
  }

  /** Drops folders older than [MAX_AGE_MS]: their rows were settled on the rules label meanwhile. */
  fun prune(ctx: Context, nowMs: Long = System.currentTimeMillis()) {
    try {
      root(ctx).listFiles()?.forEach { if (nowMs - it.lastModified() > MAX_AGE_MS) it.deleteRecursively() }
    } catch (_: Exception) {
    }
  }

  /** Delete captured data, log out and delete account. */
  fun clear(ctx: Context) {
    try {
      root(ctx).deleteRecursively()
    } catch (_: Exception) {
    }
  }
}
