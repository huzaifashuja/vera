package expo.modules.accessibilityreader

import java.io.File

/**
 * llama.cpp (src/main/cpp/CMakeLists.txt) is built for armv8.2-a+dotprod+fp16. Phones with older
 * cores (Cortex-A53/A73, Exynos M1 to M3: Galaxy A10 to A50, S8, S9, Note 8) do not have those
 * instructions and crash with SIGILL on SmolVLM2's first calculation, closing the whole app.
 * SmolVLM2 is only offered when every core reports them.
 */
object CpuFeatures {
  /** Dot product, and half-precision float math in scalar and SIMD form. */
  private val REQUIRED = listOf("asimddp", "fphp", "asimdhp")

  /** Every core's "Features" line in /proc/cpuinfo has all REQUIRED flags. No Features lines: false. */
  fun supportsLlamaBuild(cpuinfo: String): Boolean {
    val lines = cpuinfo.lineSequence()
      .filter { it.trimStart().startsWith("Features", ignoreCase = true) }
      .map { line -> line.substringAfter(':').trim().split(Regex("\\s+")).toSet() }
      .toList()
    return lines.isNotEmpty() && lines.all { flags -> REQUIRED.all { it in flags } }
  }

  val llamaBuildSupported: Boolean by lazy {
    try {
      supportsLlamaBuild(File("/proc/cpuinfo").readText())
    } catch (e: Exception) {
      Diagnostics.log("cpuinfo unreadable, SmolVLM2 off: ${e.message}")
      false
    }
  }
}
