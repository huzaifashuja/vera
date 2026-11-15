package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ModelDownloadsTest {
  private val drive = "https://drive.usercontent.google.com/download?id=abc&export=download&confirm=t"
  private val local = "http://localhost:8000/SmolVLM2-2.2B-Instruct-Q8_0.gguf"

  @Test fun noDevLinkAsksTheEdgeFunction() {
    assertNull(ModelDownloads.devUrl("", ModelDownloads.ID_SMOL_LM, "a.gguf"))
    assertNull(ModelDownloads.devUrl(null, ModelDownloads.ID_SMOL_LM, "a.gguf"))
    assertNull(ModelDownloads.devUrl("not a link", ModelDownloads.ID_SMOL_LM, "a.gguf"))
  }

  @Test fun localServerServesBothFiles() {
    assertEquals(
      "http://localhost:8000/SmolVLM2.gguf",
      ModelDownloads.devUrl(local, ModelDownloads.ID_SMOL_LM, "SmolVLM2.gguf")
    )
    assertEquals(
      "http://localhost:8000/mmproj.gguf",
      ModelDownloads.devUrl(local, ModelDownloads.ID_SMOL_MMPROJ, "mmproj.gguf")
    )
  }

  @Test fun serverAddressWithoutAFileWorks() {
    assertEquals("http://localhost:8000/a.gguf", ModelDownloads.devUrl("http://localhost:8000", ModelDownloads.ID_SMOL_LM, "a.gguf"))
    assertEquals("http://localhost:8000/a.gguf", ModelDownloads.devUrl("http://localhost:8000/", ModelDownloads.ID_SMOL_LM, "a.gguf"))
  }

  @Test fun otherServersAreNotUsedDirectly() {
    assertNull(ModelDownloads.devUrl("https://models.example.com/m.gguf", ModelDownloads.ID_SMOL_LM, "m.gguf"))
    assertNull(ModelDownloads.devUrl("https://huggingface.co/x/resolve/main/m.gguf", ModelDownloads.ID_SMOL_MMPROJ, "m.gguf"))
  }

  @Test fun expiredLinksAreAskedAgain() {
    assertTrue(ModelDownloads.isExpiredLink(403))
    assertTrue(ModelDownloads.isExpiredLink(410))
    assertTrue(ModelDownloads.isExpiredLink(400))
    assertFalse(ModelDownloads.isExpiredLink(404))
    assertFalse(ModelDownloads.isExpiredLink(500))
  }

  @Test fun cachedLinksStopBeforeTheyExpire() {
    val now = 1_000_000_000L
    assertTrue(ModelDownloads.linkStillGood(now + 10 * 60_000, now, now))
    assertFalse(ModelDownloads.linkStillGood(now + 60_000, now, now))
    assertTrue(ModelDownloads.linkStillGood(0, now, now + 3_600_000))
    assertFalse(ModelDownloads.linkStillGood(0, now, now + 7 * 3_600_000))
  }

  @Test fun webPagesAreRejected() {
    assertTrue(ModelDownloads.isWebPage("text/html; charset=utf-8"))
    assertTrue(ModelDownloads.isWebPage("TEXT/HTML"))
  }

  @Test fun filesAreAccepted() {
    assertFalse(ModelDownloads.isWebPage("application/octet-stream"))
    assertFalse(ModelDownloads.isWebPage(null))
  }

  @Test fun signedOutAsksToOpenTheApp() {
    assertTrue(ModelDownloads.linkErrorMessage(401, "unauthorized").contains("Open Sukoon"))
    assertTrue(ModelDownloads.linkErrorMessage(404, "not_configured").contains("not set up"))
  }

  @Test fun localRefusalPointsAtTheServer() {
    assertTrue(ModelDownloads.refusalMessage(local, 404).contains("model:serve"))
    assertFalse(ModelDownloads.refusalMessage(drive, 403).contains("model:serve"))
  }

  @Test fun driveWebPageExplainsTheLimit() {
    assertTrue(ModelDownloads.webPageMessage(drive).contains("Google Drive"))
  }
}
