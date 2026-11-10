package expo.modules.accessibilityreader

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Whether SmolVLM2's llama.cpp build can run, from /proc/cpuinfo. */
class CpuFeaturesTest {
  private val modern = "fp asimd evtstrm aes pmull sha1 sha2 crc32 atomics fphp asimdhp cpuid asimdrdm lrcpc dcpop asimddp"
  private val old = "fp asimd evtstrm aes pmull sha1 sha2 crc32 cpuid" // Cortex-A53, e.g. Galaxy A10

  private fun cpuinfo(vararg features: String) =
    features.mapIndexed { i, f -> "processor\t: $i\nBogoMIPS\t: 52.00\nFeatures\t: $f\nCPU implementer\t: 0x41\n" }
      .joinToString("\n")

  @Test fun modernCoresAreSupported() {
    assertTrue(CpuFeatures.supportsLlamaBuild(cpuinfo(modern, modern, modern, modern)))
  }

  @Test fun oldCoresAreNot() {
    assertFalse(CpuFeatures.supportsLlamaBuild(cpuinfo(old, old)))
  }

  @Test fun everyCoreMustHaveTheFeatures() {
    // Threads can land on any core, so one older core is enough to crash.
    assertFalse(CpuFeatures.supportsLlamaBuild(cpuinfo(modern, modern, old, old)))
  }

  @Test fun dotProductWithoutFp16IsNotEnough() {
    assertFalse(CpuFeatures.supportsLlamaBuild(cpuinfo("fp asimd crc32 atomics asimddp")))
  }

  @Test fun noFeatureLinesIsNotSupported() {
    assertFalse(CpuFeatures.supportsLlamaBuild("Processor\t: AArch64 Processor rev 4\nHardware\t: Qualcomm"))
    assertFalse(CpuFeatures.supportsLlamaBuild(""))
  }
}
