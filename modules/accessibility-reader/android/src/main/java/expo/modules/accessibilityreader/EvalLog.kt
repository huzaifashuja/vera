package expo.modules.accessibilityreader

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import java.util.concurrent.Executors

/**
 * Temporary: one row per video processed, for the Evals screen that compares the classifiers.
 * To remove: delete this file, EvalsScreen.tsx and evalStats.ts, and the calls that name EvalLog.
 * Rows hold numbers and the model's short answer, never captions or images.
 */
object EvalLog {
  private const val MAX_ROWS = 5000
  private val writer = Executors.newSingleThreadExecutor()

  data class Row(
    val itemId: Long,
    val reel: FinishedReel,
    val classifier: String,
    val model: String,
    val gate: String,
    val brainrot: Boolean?,
    val ai: Boolean?,
    val outcome: FlagsOutcome? = null,
    val queuedMs: Long? = null,
    /** For instant decisions, measured in fractions of a millisecond. */
    val instantMs: Double? = null
  )

  fun createTable(db: SQLiteDatabase) {
    db.execSQL(
      """
      CREATE TABLE IF NOT EXISTS classifier_evals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER NOT NULL,
        app TEXT NOT NULL,
        start_ts INTEGER NOT NULL,
        dwell_ms INTEGER NOT NULL,
        classifier TEXT NOT NULL,
        model TEXT NOT NULL,
        backend TEXT,
        frames INTEGER NOT NULL DEFAULT 0,
        gate TEXT NOT NULL,
        brainrot INTEGER,
        ai INTEGER,
        p_brainrot REAL,
        p_ai REAL,
        raw TEXT,
        queued_ms REAL,
        load_ms REAL,
        encode_ms REAL,
        inference_ms REAL,
        total_ms REAL,
        created_at INTEGER NOT NULL
      )
      """.trimIndent()
    )
  }

  fun record(ctx: Context, row: Row) {
    val app = ctx.applicationContext
    writer.execute {
      try {
        insert(NativeStore.get(app).writableDatabase, row)
        AccessibilityReaderModule.emitEvalUpdate()
      } catch (e: Exception) {
        Diagnostics.log("eval log failed: ${e.message}")
      }
    }
  }

  private fun insert(db: SQLiteDatabase, row: Row) {
    val o = row.outcome
    fun ContentValues.putBool(key: String, value: Boolean?) {
      if (value == null) putNull(key) else put(key, if (value) 1 else 0)
    }
    fun ContentValues.putNum(key: String, value: Double?) {
      if (value == null) putNull(key) else put(key, value)
    }
    val v = ContentValues().apply {
      put("item_id", row.itemId)
      put("app", row.reel.app)
      put("start_ts", row.reel.startTs)
      put("dwell_ms", row.reel.dwellMs)
      put("classifier", row.classifier)
      put("model", row.model)
      put("backend", o?.backend)
      put("frames", o?.frames ?: 0)
      put("gate", row.gate)
      putBool("brainrot", row.brainrot)
      putBool("ai", row.ai)
      putNum("p_brainrot", o?.pBrainrot)
      putNum("p_ai", o?.pAi)
      put("raw", o?.raw?.take(300))
      putNum("queued_ms", row.queuedMs?.toDouble())
      putNum("load_ms", o?.loadMs?.toDouble())
      putNum("encode_ms", o?.encodeMs?.toDouble())
      putNum("inference_ms", o?.inferenceMs?.toDouble() ?: row.instantMs)
      putNum("total_ms", o?.totalMs?.toDouble() ?: row.instantMs)
      put("created_at", System.currentTimeMillis())
    }
    db.insert("classifier_evals", null, v)
    db.execSQL("DELETE FROM classifier_evals WHERE id <= (SELECT MAX(id) FROM classifier_evals) - $MAX_ROWS")
  }

  fun rows(ctx: Context, limit: Int): List<Map<String, Any?>> {
    val out = ArrayList<Map<String, Any?>>()
    NativeStore.get(ctx).readableDatabase.rawQuery(
      """
      SELECT e.id, e.app, e.start_ts, e.dwell_ms, e.classifier, e.model, e.backend, e.frames, e.gate,
             e.brainrot, e.ai, e.p_brainrot, e.p_ai, e.raw, e.queued_ms, e.load_ms, e.encode_ms,
             e.inference_ms, e.total_ms, c.texts, c.ocr_texts
      FROM classifier_evals e LEFT JOIN content_items c ON c.id = e.item_id
      ORDER BY e.id DESC LIMIT ?
      """.trimIndent(),
      arrayOf(limit.toString())
    ).use { c ->
      fun num(i: Int): Double? = if (c.isNull(i)) null else c.getDouble(i)
      fun flag(i: Int): Boolean? = if (c.isNull(i)) null else c.getInt(i) == 1
      while (c.moveToNext()) {
        out.add(
          mapOf(
            "id" to c.getLong(0).toDouble(),
            "app" to c.getString(1),
            "startTs" to c.getLong(2).toDouble(),
            "dwellMs" to c.getLong(3).toDouble(),
            "classifier" to c.getString(4),
            "model" to c.getString(5),
            "backend" to c.getString(6),
            "frames" to c.getInt(7),
            "gate" to c.getString(8),
            "brainrot" to flag(9),
            "ai" to flag(10),
            "pBrainrot" to num(11),
            "pAi" to num(12),
            "raw" to c.getString(13),
            "queuedMs" to num(14),
            "loadMs" to num(15),
            "encodeMs" to num(16),
            "inferenceMs" to num(17),
            "totalMs" to num(18),
            "caption" to VideoText.content(jsonList(c.getString(19)), jsonList(c.getString(20)), maxChars = 80)
          )
        )
      }
    }
    return out
  }

  private fun jsonList(raw: String?): List<String> {
    if (raw.isNullOrEmpty()) return emptyList()
    val arr = org.json.JSONArray(raw)
    return List(arr.length()) { arr.optString(it) }
  }

  fun clear(ctx: Context) {
    NativeStore.get(ctx).writableDatabase.delete("classifier_evals", null, null)
  }
}
