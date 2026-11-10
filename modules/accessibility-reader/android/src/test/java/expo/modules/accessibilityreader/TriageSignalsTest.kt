package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class TriageSignalsTest {
  private fun flags(texts: List<String>, ocr: List<String> = emptyList(), framesSeen: Int = 0, cuts: Int = 0) =
    TriageSignals.flags(texts, ocr, dwellMs = 8_000, framesSeen = framesSeen, cuts = cuts)

  @Test fun platformAiLabelDecidesAi() {
    val f = flags(listOf("Reel by someone", "AI info", "a cat playing piano"))
    assertEquals(true, f.ai)
  }

  @Test fun youtubeSyntheticLabelDecidesAi() {
    assertEquals(true, flags(listOf("Altered or synthetic content", "Subscribe to @x")).ai)
  }

  @Test fun aiToolWatermarkOnlyCountsFromOcr() {
    assertEquals(true, flags(listOf("Reel by x"), ocr = listOf("Sora")).ai)
    // "Sora" as a person's name in a caption is not evidence.
    assertNull(flags(listOf("Happy birthday Sora, love you")).ai)
    assertEquals(true, flags(listOf("dreamy city #sora #aivideo")).ai)
  }

  @Test fun aiHashtagIsExact() {
    assertEquals(true, flags(listOf("look at this #aiart")).ai)
    assertNull(flags(listOf("#aikido training")).ai)
  }

  @Test fun brainrotStrongTag() {
    assertEquals(true, flags(listOf("tralalero tralala 💀 #brainrot")).brainrot)
    assertEquals(true, flags(listOf("story time", "Subway Surfers")).brainrot)
  }

  @Test fun weakSignalsNeedCutsOrMany() {
    assertNull(flags(listOf("sigma rizz")).brainrot)
    assertEquals(true, flags(listOf("sigma rizz"), framesSeen = 6, cuts = 5).brainrot)
    assertEquals(true, flags(listOf("sigma rizz ohio 💀")).brainrot)
  }

  @Test fun ordinaryReelStaysUnknown() {
    val f = flags(listOf("Reel by juttz_official", "Urge to be someone's Nakhrili Lugai", "Like number is 49256"))
    assertNull(f.ai)
    assertNull(f.brainrot)
  }

  @Test fun contentKeyIgnoresCounts() {
    val a = TriageSignals.contentKey("instagram", "Salman funny banter 8,983 likes")
    val b = TriageSignals.contentKey("instagram", "Salman funny banter 9,120 likes")
    assertNotNull(a)
    assertEquals(a, b)
    assertNull(TriageSignals.contentKey("instagram", "hi"))
  }

  /**
   * Local only: run with -Dtriage.samples=<tsv> exported from a phone's sukoon.db to see what the
   * gates would decide on real captures. Real captions are never committed.
   */
  @Test fun realSamplesIfProvided() {
    val path = System.getenv("TRIAGE_SAMPLES") ?: System.getProperty("triage.samples") ?: return
    val lines = File(path).readLines().filter { it.isNotBlank() }
    var glance = 0; var signals = 0; var model = 0; var skip = 0
    for (line in lines) {
      val (app, dwell, texts, ocr, frames) = line.split('\t').let { it + List(5 - it.size) { "" } }
      val t = texts.split('\u001f').filter { it.isNotBlank() }
      val o = ocr.split('\u001f').filter { it.isNotBlank() }
      val d = dwell.toLongOrNull() ?: 0
      if (!VideoText.isVideo(app, t + o)) { skip++; continue }
      val f = TriageSignals.flags(t, o, d, frames.toIntOrNull() ?: 0, 0)
      when {
        d < 3_000 -> glance++
        f.ai == true || f.brainrot == true -> signals++
        d >= 3_000 -> model++
        else -> skip++
      }
      println("app=$app dwell=${d}ms ai=${f.ai} brainrot=${f.brainrot} reason=${f.reason}")
    }
    println("TRIAGE total=${lines.size} glance=$glance signals=$signals model=$model rulesOnly=$skip")
    assertTrue(lines.isNotEmpty())
  }
}
