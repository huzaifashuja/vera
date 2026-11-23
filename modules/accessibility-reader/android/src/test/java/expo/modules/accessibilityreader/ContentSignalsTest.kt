package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ContentSignalsTest {
  private fun of(vararg lines: String) = ContentSignals.fromText(lines.toList())

  @Test fun platformAdLabelsInSeveralLanguages() {
    for (label in listOf("Sponsored", "Anzeige", "Gesponsert", "Sponsorisé", "Publicidad", "Sponsorizzato", "Gesponsord")) {
      assertEquals(label, true, of("Great sneakers", label).ad)
      assertTrue(label, VideoText.isAd(listOf("caption", label)))
    }
  }

  @Test fun creatorDisclosureIsAnAdButNotAPlatformAd() {
    assertEquals(true, of("Paid partnership", "My morning routine").ad)
    assertEquals(false, VideoText.isAd(listOf("Paid partnership", "My morning routine")))
    assertEquals(true, of("Mein Lieblingsserum #werbung").ad)
  }

  @Test fun adHashtagIsAWholeTag() {
    assertEquals(true, of("new drop #ad").ad)
    assertNull(of("#adventure time in the alps").ad)
    assertNull(of("#addicted to this song").ad)
  }

  @Test fun shoppingPush() {
    assertEquals(true, of("Use code LUMI10 for 10% off").shopping)
    assertEquals(true, of("Only 19,99 € this week").shopping)
    assertEquals(true, of("Link in bio to get yours").shopping)
    assertEquals(true, of("Rabattcode im Profil").shopping)
    assertNull(of("A quiet walk by the lake").shopping)
  }

  @Test fun clickbaitNeedsAStrongPhraseOrTwoWeakOnes() {
    assertEquals(true, of("You won't believe what happened").clickbait)
    assertEquals(true, of("Wait for the end").clickbait)
    assertEquals(true, of("INSANE secret they hid").clickbait)
    assertNull(of("An insane goal from the left back").clickbait)
  }

  @Test fun informational() {
    assertEquals(true, of("How to repot a plant, step by step").informational)
    assertEquals(true, of("Did you know octopuses have three hearts").informational)
    assertEquals(true, of("Anleitung: Fahrrad reparieren").informational)
    assertNull(of("vibes").informational)
  }

  @Test fun moodFromWords() {
    assertEquals("positive", of("Such a wholesome moment, made my day").sentiment)
    assertEquals("negative", of("Heartbroken and lonely tonight").sentiment)
    assertNull(of("Morning commute").sentiment)
  }

  @Test fun rulesNeverSayNo() {
    val s = of("Morning commute")
    assertEquals(ContentSignals.UNKNOWN, s)
  }

  @Test fun modelOverridesRulesButNotAnExplicitAd() {
    val rules = ContentSignals(sentiment = "negative", ad = true, shopping = true)
    val model = ContentSignals(sentiment = "neutral", informational = true, ad = false, clickbait = false, shopping = false)
    val merged = rules.merge(model)
    assertEquals("neutral", merged.sentiment)
    assertEquals(true, merged.ad)
    assertEquals(false, merged.shopping)
    assertEquals(true, merged.informational)
  }

  @Test fun flagsListOnlyWhatIsTrue() {
    val s = ContentSignals("positive", informational = true, ad = false, clickbait = null, shopping = true)
    assertEquals(listOf("positive", "informational", "shopping"), s.flags())
    assertEquals(emptyList<String>(), ContentSignals("neutral").flags())
  }

  @Test fun encodeRoundTrips() {
    val s = ContentSignals("negative", informational = null, ad = true, clickbait = false, shopping = null)
    assertEquals(s, ContentSignals.decode(s.encode()))
    assertEquals(ContentSignals.UNKNOWN, ContentSignals.decode(ContentSignals.UNKNOWN.encode()))
    assertNull(ContentSignals.decode("garbage"))
  }
}
