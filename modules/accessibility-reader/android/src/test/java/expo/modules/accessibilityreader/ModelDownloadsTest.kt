package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ModelDownloadsTest {
  private val hf = "https://huggingface.co/google/gemma/resolve/main/model.task"
  private val drive = "https://drive.usercontent.google.com/download?id=abc&export=download&confirm=t"

  @Test fun tokenGoesToHuggingFace() {
    assertEquals("Bearer hf_x", ModelDownloads.authorizationFor(hf, "hf_x"))
  }

  @Test fun tokenNeverGoesAnywhereElse() {
    assertNull(ModelDownloads.authorizationFor(drive, "hf_x"))
    assertNull(ModelDownloads.authorizationFor("http://huggingface.co/x", "hf_x"))
    assertNull(ModelDownloads.authorizationFor("https://huggingface.co.evil.com/x", "hf_x"))
    assertNull(ModelDownloads.authorizationFor("http://localhost:8000/model.task", "hf_x"))
  }

  @Test fun noTokenNoHeader() {
    assertNull(ModelDownloads.authorizationFor(hf, ""))
    assertNull(ModelDownloads.authorizationFor(hf, null))
  }

  @Test fun webPagesAreRejected() {
    assertTrue(ModelDownloads.isWebPage("text/html; charset=utf-8"))
    assertTrue(ModelDownloads.isWebPage("TEXT/HTML"))
  }

  @Test fun filesAreAccepted() {
    assertFalse(ModelDownloads.isWebPage("application/octet-stream"))
    assertFalse(ModelDownloads.isWebPage(null))
  }

  @Test fun gatedRefusalExplainsTheLicense() {
    assertTrue(ModelDownloads.refusalMessage(hf, 403).contains("Gemma license"))
    assertFalse(ModelDownloads.refusalMessage(drive, 403).contains("Gemma"))
  }

  @Test fun driveWebPageExplainsTheLimit() {
    assertTrue(ModelDownloads.webPageMessage(drive).contains("Google Drive"))
  }
}
