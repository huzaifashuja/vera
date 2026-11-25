package expo.modules.accessibilityreader

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray

/**
 * Native-owned store so captures survive the JS app being swiped away.
 * Raw text rows are pruned after RETENTION_MS; aggregates (added later) are kept.
 */
class NativeStore private constructor(ctx: Context) :
  SQLiteOpenHelper(ctx, DB_NAME, null, DB_VERSION) {

  private val appContext: Context = ctx.applicationContext

  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL(
      """
      CREATE TABLE content_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        reel_id TEXT NOT NULL,
        app TEXT NOT NULL,
        start_ts INTEGER NOT NULL,
        end_ts INTEGER NOT NULL,
        dwell_ms INTEGER NOT NULL,
        texts TEXT NOT NULL,
        ocr_texts TEXT NOT NULL,
        frame_count INTEGER NOT NULL,
        scroll_velocity TEXT,
        category TEXT,
        confidence REAL,
        model TEXT,
        tone TEXT,
        ai_generated INTEGER,
        triage TEXT,
        signals TEXT,
        model_raw TEXT,
        model_ms INTEGER,
        sentiment TEXT,
        informational INTEGER,
        is_ad INTEGER,
        clickbait INTEGER,
        shopping INTEGER
      )
      """.trimIndent()
    )
    db.execSQL("CREATE INDEX idx_items_start ON content_items(start_ts)")
    createAggregateTables(db)
    createWellbeingTables(db)
    createTriageTables(db)
    EvalLog.createTable(db)
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
    if (oldVersion < 2) createAggregateTables(db)
    if (oldVersion < 3) {
      db.execSQL("ALTER TABLE content_items ADD COLUMN tone TEXT")
      createWellbeingTables(db)
    }
    if (oldVersion < 4) {
      db.execSQL("ALTER TABLE content_items ADD COLUMN ai_generated INTEGER")
      db.execSQL("ALTER TABLE content_items ADD COLUMN triage TEXT")
      createTriageTables(db)
    }
    if (oldVersion < 6) EvalLog.createTable(db)
    if (oldVersion < 5) {
      for (col in listOf("signals TEXT", "model_raw TEXT", "model_ms INTEGER")) {
        try { db.execSQL("ALTER TABLE content_items ADD COLUMN $col") } catch (_: Exception) {}
      }
    }
    // 7: content signals (mood, informational, ad, clickbait, shopping) per video and in the label cache.
    if (oldVersion < 7) {
      for (col in CONTENT_COLUMNS) {
        try { db.execSQL("ALTER TABLE content_items ADD COLUMN $col") } catch (_: Exception) {}
      }
      try { db.execSQL("ALTER TABLE label_cache ADD COLUMN content TEXT") } catch (_: Exception) {}
    }
  }

  /**
   * daily_flags: minutes and videos per day for yes/no flags (ai_generated, glance, rot, in_bed, and
   * the content signals: positive, negative, informational, ad, clickbait, shopping).
   * label_cache: labels by content key, so a reel seen again is never sent to the model twice.
   */
  private fun createTriageTables(db: SQLiteDatabase) {
    db.execSQL(
      """
      CREATE TABLE IF NOT EXISTS daily_flags (
        day TEXT NOT NULL,
        app TEXT NOT NULL,
        flag TEXT NOT NULL,
        minutes REAL NOT NULL DEFAULT 0,
        reels INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (day, app, flag)
      )
      """.trimIndent()
    )
    db.execSQL(
      """
      CREATE TABLE IF NOT EXISTS label_cache (
        key TEXT PRIMARY KEY,
        brainrot INTEGER,
        ai INTEGER,
        source TEXT,
        ts INTEGER NOT NULL,
        content TEXT
      )
      """.trimIndent()
    )
  }

  private fun addFlag(db: SQLiteDatabase, day: String, app: String, flag: String, minutes: Double, reels: Int) {
    db.execSQL("INSERT OR IGNORE INTO daily_flags(day, app, flag, minutes, reels) VALUES (?, ?, ?, 0, 0)", arrayOf<Any>(day, app, flag))
    db.execSQL(
      "UPDATE daily_flags SET minutes = MAX(0, minutes + ?), reels = MAX(0, reels + ?) WHERE day = ? AND app = ? AND flag = ?",
      arrayOf<Any>(minutes, reels, day, app, flag)
    )
  }

  fun flagTotals(day: String): Map<String, Pair<Double, Int>> {
    val out = LinkedHashMap<String, Pair<Double, Int>>()
    readableDatabase.rawQuery("SELECT flag, SUM(minutes), SUM(reels) FROM daily_flags WHERE day = ? GROUP BY flag", arrayOf(day)).use { c ->
      while (c.moveToNext()) out[c.getString(0)] = c.getDouble(1) to c.getInt(2)
    }
    return out
  }

  /** brainrot to ai, each null when unknown; null when the key was never labelled. */
  fun cachedLabel(key: String): Pair<Boolean?, Boolean?>? =
    readableDatabase.rawQuery("SELECT brainrot, ai FROM label_cache WHERE key = ?", arrayOf(key)).use { c ->
      if (!c.moveToFirst()) null
      else (if (c.isNull(0)) null else c.getInt(0) == 1) to (if (c.isNull(1)) null else c.getInt(1) == 1)
    }

  /** The content signals cached with a label, or null when none were. */
  fun cachedContent(key: String): ContentSignals? =
    readableDatabase.rawQuery("SELECT content FROM label_cache WHERE key = ?", arrayOf(key)).use { c ->
      if (!c.moveToFirst() || c.isNull(0)) null else ContentSignals.decode(c.getString(0))
    }

  fun cacheLabel(key: String, brainrot: Boolean?, ai: Boolean?, source: String, content: ContentSignals? = null) {
    val v = ContentValues().apply {
      put("key", key)
      if (content == null) putNull("content") else put("content", content.encode())
      if (brainrot == null) putNull("brainrot") else put("brainrot", if (brainrot) 1 else 0)
      if (ai == null) putNull("ai") else put("ai", if (ai) 1 else 0)
      put("source", source)
      put("ts", System.currentTimeMillis())
    }
    writableDatabase.insertWithOnConflict("label_cache", null, v, SQLiteDatabase.CONFLICT_REPLACE)
  }

  /** Tone minutes per day and the nudges sent. Kept like the other aggregates. */
  private fun createWellbeingTables(db: SQLiteDatabase) {
    db.execSQL(
      """
      CREATE TABLE IF NOT EXISTS daily_tone_minutes (
        day TEXT NOT NULL,
        app TEXT NOT NULL,
        tone TEXT NOT NULL,
        minutes REAL NOT NULL DEFAULT 0,
        reels INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (day, app, tone)
      )
      """.trimIndent()
    )
    db.execSQL(
      """
      CREATE TABLE IF NOT EXISTS nudges (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts INTEGER NOT NULL,
        day TEXT NOT NULL,
        type TEXT NOT NULL,
        minutes REAL NOT NULL
      )
      """.trimIndent()
    )
  }

  /** Aggregates outlive the 14-day raw rows. */
  private fun createAggregateTables(db: SQLiteDatabase) {
    db.execSQL(
      """
      CREATE TABLE IF NOT EXISTS daily_category_minutes (
        day TEXT NOT NULL,
        app TEXT NOT NULL,
        category TEXT NOT NULL,
        minutes REAL NOT NULL DEFAULT 0,
        reels INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (day, app, category)
      )
      """.trimIndent()
    )
    db.execSQL(
      """
      CREATE TABLE IF NOT EXISTS daily_screen_time (
        day TEXT NOT NULL,
        app TEXT NOT NULL,
        minutes REAL NOT NULL,
        opens INTEGER NOT NULL,
        late_night_minutes REAL NOT NULL,
        PRIMARY KEY (day, app)
      )
      """.trimIndent()
    )
  }

  /**
   * [countable] false: keep the row for review, but leave daily totals and the video count alone.
   * [inBed]: watched lying down at night (PostureSensor estimate), added to the day's "in_bed" flag.
   * Only those minutes are kept; no sensor values are stored.
   */
  fun insert(reel: FinishedReel, cls: RuleClassifier.Result, countable: Boolean = true, inBed: Boolean = false): Long {
    val db = writableDatabase
    db.beginTransaction()
    try {
      val id = insertItem(db, reel, cls)
      if (!countable) {
        // Platform ads are not watched videos, but the day still counts the ads (and shop pushes) seen.
        if (cls.triage == "ad") {
          val minutes = reel.dwellMs / 60_000.0
          for (flag in cls.content.flags()) addFlag(db, DayKeys.of(reel.startTs), reel.app, flag, minutes, 1)
        }
        db.setTransactionSuccessful()
        return id
      }
      // Two statements instead of ON CONFLICT upsert, which needs SQLite 3.24 (Android 11+).
      val key = arrayOf<Any>(DayKeys.of(reel.startTs), reel.app, cls.category)
      db.execSQL(
        "INSERT OR IGNORE INTO daily_category_minutes(day, app, category, minutes, reels) VALUES (?, ?, ?, 0, 0)",
        key
      )
      db.execSQL(
        "UPDATE daily_category_minutes SET minutes = minutes + ?, reels = reels + 1 " +
          "WHERE day = ? AND app = ? AND category = ?",
        arrayOf<Any>(reel.dwellMs / 60_000.0, key[0], key[1], key[2])
      )
      val toneKey = arrayOf<Any>(key[0], reel.app, cls.tone)
      db.execSQL(
        "INSERT OR IGNORE INTO daily_tone_minutes(day, app, tone, minutes, reels) VALUES (?, ?, ?, 0, 0)",
        toneKey
      )
      db.execSQL(
        "UPDATE daily_tone_minutes SET minutes = minutes + ?, reels = reels + 1 WHERE day = ? AND app = ? AND tone = ?",
        arrayOf<Any>(reel.dwellMs / 60_000.0, toneKey[0], toneKey[1], toneKey[2])
      )
      val day = key[0] as String
      val minutes = reel.dwellMs / 60_000.0
      if (cls.ai == true) addFlag(db, day, reel.app, "ai_generated", minutes, 1)
      if (Labels.isRot(cls.tone, cls.ai)) addFlag(db, day, reel.app, "rot", minutes, 1)
      if (cls.triage == "glance") addFlag(db, day, reel.app, "glance", minutes, 1)
      if (inBed) addFlag(db, day, reel.app, "in_bed", minutes, 1)
      for (flag in cls.content.flags()) addFlag(db, day, reel.app, flag, minutes, 1)
      db.setTransactionSuccessful()
      return id
    } finally {
      db.endTransaction()
    }
  }

  fun categoryMinutes(day: String): List<Triple<String, Double, Int>> {
    val out = ArrayList<Triple<String, Double, Int>>()
    readableDatabase.rawQuery(
      "SELECT category, SUM(minutes), SUM(reels) FROM daily_category_minutes WHERE day = ? GROUP BY category",
      arrayOf(day)
    ).use { c ->
      while (c.moveToNext()) out.add(Triple(c.getString(0), c.getDouble(1), c.getInt(2)))
    }
    return out
  }

  /**
   * Replaces the instant rules label with a better one (from SmolVLM2) and moves
   * the video's minutes between categories and tones in the daily totals. The video count is
   * unchanged: the video was already counted when it was first stored.
   */
  fun relabel(id: Long, reel: FinishedReel, old: RuleClassifier.Result, new: RuleClassifier.Result) {
    val db = writableDatabase
    val day = DayKeys.of(reel.startTs)
    val minutes = reel.dwellMs / 60_000.0
    db.beginTransaction()
    try {
      db.execSQL(
        "UPDATE content_items SET category = ?, tone = ?, confidence = ?, model = ? WHERE id = ?",
        arrayOf<Any>(new.category, new.tone, new.confidence, new.model, id)
      )
      if (old.category != new.category) moveMinutes(db, "daily_category_minutes", "category", day, reel.app, old.category, new.category, minutes)
      if (old.tone != new.tone) moveMinutes(db, "daily_tone_minutes", "tone", day, reel.app, old.tone, new.tone, minutes)
      if ((old.ai == true) != (new.ai == true)) {
        addFlag(db, day, reel.app, "ai_generated", if (new.ai == true) minutes else -minutes, if (new.ai == true) 1 else -1)
      }
      val oldRot = Labels.isRot(old.tone, old.ai)
      val newRot = Labels.isRot(new.tone, new.ai)
      if (oldRot != newRot) addFlag(db, day, reel.app, "rot", if (newRot) minutes else -minutes, if (newRot) 1 else -1)
      // Content flags move like the others: off for what the model took back, on for what it added.
      val oldFlags = old.content.flags().toSet()
      val newFlags = new.content.flags().toSet()
      for (flag in oldFlags - newFlags) addFlag(db, day, reel.app, flag, -minutes, -1)
      for (flag in newFlags - oldFlags) addFlag(db, day, reel.app, flag, minutes, 1)
      val cv = ContentValues().apply { putContent(this, new.content) }
      db.update("content_items", cv, "id = ?", arrayOf(id.toString()))
      db.execSQL(
        "UPDATE content_items SET ai_generated = ?, triage = ?, model_raw = ?, model_ms = ? WHERE id = ?",
        arrayOf<Any?>(new.ai?.let { if (it) 1 else 0 }, new.triage, new.modelRaw, new.modelMs, id)
      )
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  private fun moveMinutes(db: SQLiteDatabase, table: String, col: String, day: String, app: String, from: String, to: String, minutes: Double) {
    db.execSQL(
      "UPDATE $table SET minutes = MAX(0, minutes - ?), reels = MAX(0, reels - 1) WHERE day = ? AND app = ? AND $col = ?",
      arrayOf<Any>(minutes, day, app, from)
    )
    db.execSQL("INSERT OR IGNORE INTO $table(day, app, $col, minutes, reels) VALUES (?, ?, ?, 0, 0)", arrayOf<Any>(day, app, to))
    db.execSQL(
      "UPDATE $table SET minutes = minutes + ?, reels = reels + 1 WHERE day = ? AND app = ? AND $col = ?",
      arrayOf<Any>(minutes, day, app, to)
    )
  }

  /** Videos closed today, all apps. */
  fun reelCount(day: String): Int =
    readableDatabase.rawQuery("SELECT COALESCE(SUM(reels), 0) FROM daily_category_minutes WHERE day = ?", arrayOf(day)).use { c ->
      if (c.moveToFirst()) c.getInt(0) else 0
    }

  fun toneMinutes(day: String): Map<String, Double> {
    val out = LinkedHashMap<String, Double>()
    readableDatabase.rawQuery(
      "SELECT tone, SUM(minutes) FROM daily_tone_minutes WHERE day = ? GROUP BY tone ORDER BY SUM(minutes) DESC",
      arrayOf(day)
    ).use { c ->
      while (c.moveToNext()) out[c.getString(0)] = c.getDouble(1)
    }
    return out
  }

  fun logNudge(ts: Long, type: String, minutes: Double) {
    writableDatabase.execSQL(
      "INSERT INTO nudges(ts, day, type, minutes) VALUES (?, ?, ?, ?)",
      arrayOf<Any>(ts, DayKeys.of(ts), type, minutes)
    )
  }

  fun nudgeCounts(day: String): Map<String, Int> {
    val out = LinkedHashMap<String, Int>()
    readableDatabase.rawQuery("SELECT type, COUNT(*) FROM nudges WHERE day = ? GROUP BY type", arrayOf(day)).use { c ->
      while (c.moveToNext()) out[c.getString(0)] = c.getInt(1)
    }
    return out
  }

  fun nudges(sinceMs: Long): List<Map<String, Any?>> {
    val out = ArrayList<Map<String, Any?>>()
    readableDatabase.rawQuery(
      "SELECT ts, type, minutes FROM nudges WHERE ts >= ? ORDER BY ts DESC LIMIT 100",
      arrayOf(sinceMs.toString())
    ).use { c ->
      while (c.moveToNext()) {
        out.add(mapOf("ts" to c.getLong(0).toDouble(), "type" to c.getString(1), "minutes" to c.getDouble(2)))
      }
    }
    return out
  }

  fun cachedScreenTime(day: String): Map<String, UsageStatsCollector.AppTime>? {
    val out = HashMap<String, UsageStatsCollector.AppTime>()
    var found = false
    readableDatabase.rawQuery(
      "SELECT app, minutes, opens, late_night_minutes FROM daily_screen_time WHERE day = ?",
      arrayOf(day)
    ).use { c ->
      while (c.moveToNext()) {
        found = true
        out[c.getString(0)] = UsageStatsCollector.AppTime(c.getDouble(1), c.getInt(2), c.getDouble(3))
      }
    }
    return if (found) out else null
  }

  /** Only complete past days are cached; an empty day is stored as a zero row for each app. */
  fun cacheScreenTime(day: String, times: Map<String, UsageStatsCollector.AppTime>) {
    val db = writableDatabase
    db.beginTransaction()
    try {
      for (app in ServicePrefs.APPS) {
        val t = times[app] ?: UsageStatsCollector.AppTime()
        db.execSQL(
          "INSERT OR REPLACE INTO daily_screen_time(day, app, minutes, opens, late_night_minutes) VALUES (?, ?, ?, ?, ?)",
          arrayOf(day, app, t.minutes, t.opens, t.lateNightMinutes)
        )
      }
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  private fun insertItem(db: SQLiteDatabase, reel: FinishedReel, cls: RuleClassifier.Result): Long {
    val values = ContentValues().apply {
      put("reel_id", reel.reelId)
      put("app", reel.app)
      put("start_ts", reel.startTs)
      put("end_ts", reel.endTs)
      put("dwell_ms", reel.dwellMs)
      put("texts", JSONArray(reel.texts).toString())
      put("ocr_texts", JSONArray(reel.ocrTexts).toString())
      put("frame_count", reel.frameCount)
      put("scroll_velocity", reel.scrollVelocity)
      put("category", cls.category)
      put("confidence", cls.confidence)
      put("model", cls.model)
      put("tone", cls.tone)
      if (cls.ai == null) putNull("ai_generated") else put("ai_generated", if (cls.ai) 1 else 0)
      put("triage", cls.triage)
      put("signals", cls.signals)
      put("model_raw", cls.modelRaw)
      if (cls.modelMs == null) putNull("model_ms") else put("model_ms", cls.modelMs)
      putContent(this, cls.content)
    }
    return db.insert("content_items", null, values)
  }

  private fun putContent(v: ContentValues, c: ContentSignals) {
    fun bool(col: String, b: Boolean?) = if (b == null) v.putNull(col) else v.put(col, if (b) 1 else 0)
    if (c.sentiment == null) v.putNull("sentiment") else v.put("sentiment", c.sentiment)
    bool("informational", c.informational)
    bool("is_ad", c.ad)
    bool("clickbait", c.clickbait)
    bool("shopping", c.shopping)
  }

  private fun android.database.Cursor.content(first: Int): ContentSignals {
    fun bool(i: Int): Boolean? = if (isNull(i)) null else getInt(i) == 1
    return ContentSignals(
      sentiment = if (isNull(first)) null else getString(first),
      informational = bool(first + 1), ad = bool(first + 2), clickbait = bool(first + 3), shopping = bool(first + 4)
    )
  }

  fun items(sinceMs: Long, limit: Int): List<Map<String, Any?>> {
    val out = ArrayList<Map<String, Any?>>()
    readableDatabase.rawQuery(
      "SELECT reel_id, app, start_ts, end_ts, dwell_ms, texts, ocr_texts, frame_count, " +
        "scroll_velocity, category, confidence, model, tone, ai_generated, triage, signals, model_raw, model_ms, " +
        "sentiment, informational, is_ad, clickbait, shopping FROM content_items " +
        "WHERE start_ts >= ? ORDER BY start_ts DESC LIMIT ?",
      arrayOf(sinceMs.toString(), limit.toString())
    ).use { c ->
      while (c.moveToNext()) {
        out.add(
          mapOf(
            "reelId" to c.getString(0),
            "app" to c.getString(1),
            "startTs" to c.getLong(2).toDouble(),
            "endTs" to c.getLong(3).toDouble(),
            "dwellMs" to c.getLong(4).toDouble(),
            "texts" to jsonList(c.getString(5)),
            "ocrTexts" to jsonList(c.getString(6)),
            "frameCount" to c.getInt(7),
            "scrollVelocity" to c.getString(8),
            "category" to c.getString(9),
            "confidence" to c.getDouble(10),
            "model" to c.getString(11),
            "tone" to (c.getString(12) ?: Tones.NEUTRAL),
            "aiGenerated" to (if (c.isNull(13)) null else c.getInt(13) == 1),
            "triage" to (c.getString(14) ?: "rules"),
            "signals" to c.getString(15),
            "modelRaw" to c.getString(16),
            "modelMs" to (if (c.isNull(17)) null else c.getLong(17).toDouble())
          ) + c.content(18).let { s ->
            mapOf(
              "sentiment" to s.sentiment,
              "informational" to s.informational,
              "isAd" to s.ad,
              "clickbait" to s.clickbait,
              "shopping" to s.shopping
            )
          }
        )
      }
    }
    return out
  }

  fun count(): Int =
    readableDatabase.rawQuery("SELECT COUNT(*) FROM content_items", null).use { c ->
      if (c.moveToFirst()) c.getInt(0) else 0
    }

  // ---- videos waiting for the model ------------------------------------------------------------
  // queued        stored with the instant label, waiting in the in-memory queue
  // model_running the model started on it
  // model_retry   the model is trying it a second time after the service died on the first try
  // A restart loses the in-memory queue; these states let the service pick the work up again.

  /** A video still waiting for (or cut off during) its model call, rebuilt from its row. */
  class Pending(val id: Long, val reel: FinishedReel, val stored: RuleClassifier.Result, val wasRunning: Boolean)

  /** Videos from [sinceMs] on still waiting for Gemini Nano (queued or being labelled). */
  fun countWaiting(sinceMs: Long): Int =
    readableDatabase.rawQuery(
      "SELECT COUNT(*) FROM content_items WHERE triage IN ('queued', 'model_running', 'model_retry') AND start_ts >= ?",
      arrayOf(sinceMs.toString())
    ).use { c -> if (c.moveToFirst()) c.getInt(0) else 0 }

  /** Moves a waiting row to [state]. Rows already labelled are left alone. */
  fun setPendingState(id: Long, state: String) {
    writableDatabase.execSQL(
      "UPDATE content_items SET triage = ? WHERE id = ? AND triage IN ('queued', 'model_running', 'model_retry')",
      arrayOf<Any>(state, id)
    )
  }

  /**
   * After a restart: rows older than [sinceMs] keep their instant label, a second try that died
   * again is marked failed (so one bad video cannot crash the model forever), and the rest come
   * back to be queued again, longest watched first.
   */
  fun takePending(sinceMs: Long, limit: Int): List<Pending> {
    val db = writableDatabase
    db.execSQL(
      "UPDATE content_items SET triage = 'rules' WHERE triage IN ('queued', 'model_running', 'model_retry') AND start_ts < ?",
      arrayOf<Any>(sinceMs)
    )
    db.execSQL("UPDATE content_items SET triage = 'model_failed' WHERE triage = 'model_retry'")
    val out = ArrayList<Pending>()
    db.rawQuery(
      "SELECT id, reel_id, app, start_ts, end_ts, dwell_ms, texts, ocr_texts, category, confidence, model, tone, " +
        "ai_generated, triage, signals, sentiment, informational, is_ad, clickbait, shopping FROM content_items " +
        "WHERE triage IN ('queued', 'model_running') " +
        "ORDER BY dwell_ms DESC LIMIT ?",
      arrayOf(limit.toString())
    ).use { c ->
      while (c.moveToNext()) {
        val texts = JSONArray(c.getString(6) ?: "[]")
        val ocr = JSONArray(c.getString(7) ?: "[]")
        val reel = FinishedReel(
          reelId = c.getString(1), app = c.getString(2), startTs = c.getLong(3), endTs = c.getLong(4),
          dwellMs = c.getLong(5), texts = List(texts.length()) { texts.getString(it) },
          ocrTexts = List(ocr.length()) { ocr.getString(it) }, frameCount = 0, thumbBase64 = null,
          scrollVelocity = "unknown", frames = emptyList()
        )
        val stored = RuleClassifier.Result(
          category = c.getString(8), confidence = c.getDouble(9), model = c.getString(10) ?: "rules",
          tone = c.getString(11) ?: Tones.NEUTRAL, ai = if (c.isNull(12)) null else c.getInt(12) == 1,
          triage = c.getString(13), signals = c.getString(14), content = c.content(15)
        )
        out.add(Pending(c.getLong(0), reel, stored, wasRunning = c.getString(13) == "model_running"))
      }
    }
    return out
  }

  fun deleteAll() {
    RecentReels.clear(appContext)
    // Screenshots saved for videos waiting for Gemini Nano (FrameStash) go with the rows.
    FrameStash.clear(appContext)
    val db = writableDatabase
    db.delete("content_items", null, null)
    db.delete("daily_category_minutes", null, null)
    db.delete("daily_screen_time", null, null)
    db.delete("daily_tone_minutes", null, null)
    db.delete("nudges", null, null)
    db.delete("daily_flags", null, null)
    db.delete("label_cache", null, null)
    db.delete("classifier_evals", null, null)
  }

  fun prune(now: Long = System.currentTimeMillis()) {
    writableDatabase.delete(
      "content_items",
      "start_ts < ?",
      arrayOf((now - RETENTION_MS).toString())
    )
  }

  private fun jsonList(raw: String?): List<String> {
    if (raw.isNullOrEmpty()) return emptyList()
    val arr = JSONArray(raw)
    return List(arr.length()) { arr.optString(it) }
  }

  companion object {
    private const val DB_NAME = "sukoon.db"
    private const val DB_VERSION = 7
    private val CONTENT_COLUMNS = listOf(
      "sentiment TEXT", "informational INTEGER", "is_ad INTEGER", "clickbait INTEGER", "shopping INTEGER"
    )
    private const val RETENTION_MS = 14L * 24 * 60 * 60 * 1000

    @Volatile private var instance: NativeStore? = null

    fun get(ctx: Context): NativeStore =
      instance ?: synchronized(this) {
        instance ?: NativeStore(ctx.applicationContext).also { instance = it }
      }
  }
}
