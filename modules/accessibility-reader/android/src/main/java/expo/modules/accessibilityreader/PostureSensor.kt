package expo.modules.accessibilityreader

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Handler
import android.os.SystemClock
import java.util.Calendar
import kotlin.math.abs
import kotlin.math.sqrt

/** How the phone is held, from gravity and the gyroscope. An estimate, never a measurement. */
enum class Posture { UPRIGHT, LYING, UNKNOWN }

/**
 * Estimates whether the user is lying down while a target video app is in front, from how the
 * phone is held. Listens only while a capture session runs ([start] / [stop]), at the normal
 * (about 5 Hz) rate with batching, and unregisters when the session stops or the screen turns off.
 *
 * Privacy: raw sensor values stay in this object's memory for one window (a few seconds) and are
 * then reduced to one [Posture]. They are never stored, logged or sent anywhere. Only the per-day
 * in-bed minutes are kept (NativeStore, flag "in_bed").
 *
 * The study behind the in-bed check-in (Kheirinejad and others 2022, DOI 10.1007/s00779-022-01694-w)
 * detected "in bed" with an Oura ring, not with phone sensors. Reading posture from the phone is
 * our own engineering estimate.
 */
class PostureSensor(
  ctx: Context,
  private val handler: Handler,
  /** Display rotation (Surface.ROTATION_*): 90 and 270 are landscape. */
  private val rotation: () -> Int
) : SensorEventListener {
  private val manager = ctx.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
  private var gravitySensor: Sensor? = null
  private var gyroSensor: Sensor? = null
  /** True when gravity comes from the raw accelerometer through the low-pass filter. */
  private var lowPass = false
  private var running = false

  // The current window: summed gravity and squared angular speed. Cleared every window.
  private var windowStart = 0L
  private var gSumX = 0.0
  private var gSumY = 0.0
  private var gSumZ = 0.0
  private var gCount = 0
  private var gyroSq = 0.0
  private var gyroCount = 0
  private var lpX = 0.0
  private var lpY = 0.0
  private var lpZ = 0.0
  private var lpPrimed = false

  /** Classified windows of the last few minutes (wall time of the window end and its posture). */
  private val windows = ArrayDeque<Window>()

  @Synchronized
  fun start() {
    if (running) return
    val m = manager ?: return
    val gravity = m.getDefaultSensor(Sensor.TYPE_GRAVITY)
    val sensor = gravity ?: m.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: run {
      Diagnostics.log("posture: no gravity or accelerometer sensor")
      return
    }
    gravitySensor = sensor
    lowPass = gravity == null
    gyroSensor = m.getDefaultSensor(Sensor.TYPE_GYROSCOPE)
    resetWindow(System.currentTimeMillis())
    lpPrimed = false
    // Batching lets the sensor hub hold events for up to a second, so the CPU wakes less often.
    m.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL, MAX_LATENCY_US, handler)
    gyroSensor?.let { m.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL, MAX_LATENCY_US, handler) }
    running = true
    Diagnostics.log("posture start gravity=${if (lowPass) "accelerometer" else "gravity"} gyro=${gyroSensor != null}")
  }

  @Synchronized
  fun stop(reason: String) {
    if (!running) return
    manager?.unregisterListener(this)
    running = false
    val recent = windows.filter { System.currentTimeMillis() - it.endMs <= LOG_SUMMARY_MS }
    Diagnostics.log(
      "posture stop reason=$reason windows=${recent.size} lying=${recent.count { it.posture == Posture.LYING }} " +
        "upright=${recent.count { it.posture == Posture.UPRIGHT }}"
    )
    resetWindow(0L)
  }

  /** Was the phone mostly held lying down between [startMs] and [endMs]? */
  @Synchronized
  fun mostlyLying(startMs: Long, endMs: Long): Boolean = InBed.mostlyLying(windows.toList(), startMs, endMs)

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

  @Synchronized
  override fun onSensorChanged(event: SensorEvent) {
    if (!running) return
    // Event time (nanoseconds since boot) as wall time, so batched events land in the right window.
    val ts = System.currentTimeMillis() - (SystemClock.elapsedRealtimeNanos() - event.timestamp) / 1_000_000L
    if (windowStart == 0L) windowStart = ts
    when (event.sensor.type) {
      Sensor.TYPE_GYROSCOPE -> {
        val (x, y, z) = Triple(event.values[0].toDouble(), event.values[1].toDouble(), event.values[2].toDouble())
        gyroSq += x * x + y * y + z * z
        gyroCount += 1
      }
      Sensor.TYPE_GRAVITY -> addGravity(event.values[0].toDouble(), event.values[1].toDouble(), event.values[2].toDouble())
      Sensor.TYPE_ACCELEROMETER -> {
        val (x, y, z) = Triple(event.values[0].toDouble(), event.values[1].toDouble(), event.values[2].toDouble())
        if (!lpPrimed) {
          lpX = x; lpY = y; lpZ = z; lpPrimed = true
        } else {
          lpX = LOW_PASS_ALPHA * lpX + (1 - LOW_PASS_ALPHA) * x
          lpY = LOW_PASS_ALPHA * lpY + (1 - LOW_PASS_ALPHA) * y
          lpZ = LOW_PASS_ALPHA * lpZ + (1 - LOW_PASS_ALPHA) * z
        }
        addGravity(lpX, lpY, lpZ)
      }
    }
    if (ts - windowStart >= InBed.WINDOW_MS) closeWindow(ts)
  }

  private fun addGravity(x: Double, y: Double, z: Double) {
    gSumX += x
    gSumY += y
    gSumZ += z
    gCount += 1
  }

  private fun closeWindow(now: Long) {
    val posture = if (gCount < MIN_SAMPLES) {
      Posture.UNKNOWN
    } else {
      val gyroRms = if (gyroSensor == null || gyroCount == 0) null else sqrt(gyroSq / gyroCount)
      val r = try { rotation() } catch (_: Exception) { 0 }
      InBed.classify(gSumX / gCount, gSumY / gCount, gSumZ / gCount, gyroRms, landscape = r == 1 || r == 3)
    }
    windows.addLast(Window(now, posture))
    while (windows.isNotEmpty() && now - windows.first().endMs > KEEP_MS) windows.removeFirst()
    resetWindow(now)
  }

  private fun resetWindow(start: Long) {
    windowStart = start
    gSumX = 0.0
    gSumY = 0.0
    gSumZ = 0.0
    gCount = 0
    gyroSq = 0.0
    gyroCount = 0
  }

  data class Window(val endMs: Long, val posture: Posture)

  companion object {
    /** About one second of batching in the sensor hub. */
    private const val MAX_LATENCY_US = 1_000_000
    /** Fewer gravity samples than this in a window: too little to tell. */
    private const val MIN_SAMPLES = 5
    /** Low-pass weight for the accelerometer fallback (keeps gravity, drops hand shake). */
    private const val LOW_PASS_ALPHA = 0.8
    /** Windows older than this are dropped (a reel is never longer than this in practice). */
    private const val KEEP_MS = 30 * 60_000L
    private const val LOG_SUMMARY_MS = 10 * 60_000L
  }
}

/**
 * Pure in-bed logic, unit tested in PostureSensorTest. Every threshold here is our own estimate
 * from phone geometry, not a number from a study.
 *
 * Android device axes: x to the right of the screen, y up the long side, z out of the screen
 * toward the face. A gravity reading points away from the ground: held upright in portrait it is
 * about +9.8 on y; flat on a table screen up, +9.8 on z; held above the face screen down, -9.8 on z.
 */
object InBed {
  /** One posture per this many milliseconds of sensor data. */
  const val WINDOW_MS = 3_000L

  /**
   * Lying on the back: the screen faces down toward the face. Up must point out of the back of the
   * phone at least this much (unit z at or below -0.5: the screen tilted 30 degrees or more past
   * horizontal, face down). Sitting or standing, the eyes are above the screen, so it faces up.
   */
  const val LYING_BACK_Z = -0.5

  /**
   * Lying on a side, phone in portrait in front of the face: the long side is level and gravity
   * runs along x. Unit |x| at least 0.75 (x within about 41 degrees of vertical) ...
   */
  const val LYING_SIDE_X = 0.75

  /** ... and the long side close to level (unit |y| at most 0.5, within 30 degrees of level). */
  const val LYING_SIDE_MAX_Y = 0.5

  /**
   * Upright grip (sitting or standing): the screen's vertical axis at least this much along gravity
   * (within about 63 degrees of vertical), screen not facing down. Covers looking down at the lap.
   */
  const val UPRIGHT_VERTICAL = 0.45

  /**
   * Held still: root mean square angular speed below this (rad/s, about 20 degrees a second).
   * Thumb scrolling in bed stays well under it; walking or shifting around goes over it.
   */
  const val STILL_GYRO_RMS = 0.35

  /** Gravity readings much weaker than 1 g (in m/s2) are not trusted. */
  const val MIN_GRAVITY = 6.0

  /** The in-bed hours: from 21:00 up to (not including) 06:00, local time. */
  const val BED_FROM_HOUR = 21
  const val BED_UNTIL_HOUR = 6

  /** A reel with no window of its own may use the last one if it ended this close to the reel start. */
  const val NEAREST_WINDOW_MS = 2 * WINDOW_MS

  /**
   * One window's posture from its mean gravity vector (device axes, m/s2) and gyroscope RMS
   * (rad/s, null without a gyroscope). [landscape]: the display is rotated sideways, so gravity
   * along x means a sideways grip, not lying on a side. Without a gyroscope stillness cannot be
   * confirmed, so lying is never reported (unknown instead): a missed check-in is better than a wrong one.
   */
  fun classify(gx: Double, gy: Double, gz: Double, gyroRms: Double?, landscape: Boolean = false): Posture {
    val g = sqrt(gx * gx + gy * gy + gz * gz)
    if (g < MIN_GRAVITY || g.isNaN()) return Posture.UNKNOWN
    val ux = gx / g
    val uy = gy / g
    val uz = gz / g
    val still = gyroRms != null && gyroRms < STILL_GYRO_RMS
    val onBack = uz <= LYING_BACK_Z
    val onSide = !landscape && abs(ux) >= LYING_SIDE_X && abs(uy) <= LYING_SIDE_MAX_Y
    if (onBack || onSide) return if (still) Posture.LYING else Posture.UNKNOWN
    val vertical = if (landscape) abs(ux) else uy
    return if (vertical >= UPRIGHT_VERTICAL) Posture.UPRIGHT else Posture.UNKNOWN
  }

  /**
   * More than half of the windows overlapping the reel were lying (unknown counts against). A reel
   * shorter than a window may borrow the last window that ended just before it.
   */
  fun mostlyLying(windows: List<PostureSensor.Window>, startMs: Long, endMs: Long): Boolean {
    var during = windows.filter { it.endMs > startMs && it.endMs - WINDOW_MS < endMs }
    if (during.isEmpty()) {
      during = listOfNotNull(windows.lastOrNull { it.endMs <= startMs && startMs - it.endMs <= NEAREST_WINDOW_MS })
    }
    if (during.isEmpty()) return false
    return during.count { it.posture == Posture.LYING } * 2 > during.size
  }

  fun isBedtimeHour(hour: Int): Boolean = hour >= BED_FROM_HOUR || hour < BED_UNTIL_HOUR

  fun isBedtime(ms: Long): Boolean =
    isBedtimeHour(Calendar.getInstance().apply { timeInMillis = ms }.get(Calendar.HOUR_OF_DAY))

  /**
   * The night a time belongs to, as the day key of its evening: 23:30 on the 14th and 02:00 on the
   * 15th are both night "14th". Used to send the in-bed check-in at most once a night.
   */
  fun nightOf(ms: Long): String = DayKeys.of(ms - BED_UNTIL_HOUR * 60 * 60_000L)
}
