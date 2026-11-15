package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Reel boundaries and rewatch detection, with made-up captions. */
class ReelKeysTest {
  // ---- keys ----

  @Test fun keyDropsInterfaceTextTimersAndCounters() {
    val texts = listOf(
      "creator.name", "Cooking rice the easy way #food", "Song title • Artist",
      "Like video. 12.3K likes", "Read or add comments", "common iv content", "For You", "Following",
      "0 minutes 12 seconds of 0 minutes 30 seconds", "12,345", "Direct", "... more"
    )
    assertEquals(
      setOf("creator.name", "Cooking rice the easy way #food", "Song title • Artist"),
      ReelKeys.keyOf(texts)
    )
  }

  @Test fun tiktokLiteInterfaceDoesNotDominateTheKey() {
    // The bug seen on the phone: 8 videos merged because the fixed labels made every key look alike.
    val chrome = listOf("common iv content", "See more", "Explore", "Inbox", "Following", "Friends", "For You", "Creative home plus")
    val a = ReelKeys.keyOf(listOf("user_one", "First video caption") + chrome)
    val b = ReelKeys.keyOf(listOf("user_two", "Second video caption") + chrome)
    assertTrue(ReelKeys.isNewReel(b, a, recentSwipe = true))
    assertTrue(ReelKeys.isNewReel(b, a, recentSwipe = false))
  }

  // ---- boundaries ----

  private val reelA = setOf("creator_a", "caption of reel a", "song a")
  private val reelB = setOf("creator_b", "caption of reel b", "song b")

  @Test fun firstReelAlwaysStarts() {
    assertTrue(ReelKeys.isNewReel(reelA, null, recentSwipe = false))
  }

  @Test fun differentCaptionIsNewReelWithOrWithoutSwipe() {
    assertTrue(ReelKeys.isNewReel(reelB, reelA, recentSwipe = true))
    assertTrue(ReelKeys.isNewReel(reelB, reelA, recentSwipe = false))
  }

  @Test fun sameReelIsNotNew() {
    assertFalse(ReelKeys.isNewReel(reelA, reelA, recentSwipe = true))
    assertFalse(ReelKeys.isNewReel(reelA, reelA, recentSwipe = false))
  }

  @Test fun oneButtonAppearingAfterASwipeDoesNotSplitTheReel() {
    // Seen on YouTube: an ignored swipe, then "Shop now" appeared on the same ad (3 of 4 shared).
    assertFalse(ReelKeys.isNewReel(reelA + "Shop now", reelA, recentSwipe = true))
  }

  @Test fun onlyInterfaceTextAfterSwipeIsTheNextReelLoading() {
    assertTrue(ReelKeys.isNewReel(emptySet(), reelA, recentSwipe = true))
  }

  @Test fun onlyInterfaceTextWithoutSwipeKeepsTheCurrentReel() {
    assertFalse(ReelKeys.isNewReel(emptySet(), reelA, recentSwipe = false))
  }

  @Test fun textArrivingForAReelThatHadNoneIsNew() {
    assertTrue(ReelKeys.isNewReel(reelB, emptySet(), recentSwipe = false))
  }

  @Test fun captionLoadingLineByLineWithoutSwipeIsTheSameReel() {
    // Only the creator first, then caption and song: a third in common, but nothing was swiped.
    assertFalse(ReelKeys.isNewReel(reelA, setOf("creator_a"), recentSwipe = false))
    // The comments opening adds many lines around the same caption.
    assertFalse(ReelKeys.isNewReel(reelA + setOf("comment one", "comment two", "comment three", "comment four"), reelA, recentSwipe = false))
  }

  @Test fun moreTextAfterASwipeIsStillJudgedBySimilarity() {
    assertTrue(ReelKeys.isNewReel(reelA, setOf("creator_a"), recentSwipe = true))
  }

  @Test fun captionArrivingForASwipedToReelKeepsItsStart() {
    // Swiped to, only interface text so far: the caption that arrives is this reel loading.
    assertTrue(ReelKeys.stillLoading(reelB, emptySet(), startedBySwipe = true, ageMs = 1_200, swipeSince = false))
    // Part of it first, then the rest.
    assertTrue(ReelKeys.stillLoading(reelB, setOf("creator_b"), startedBySwipe = true, ageMs = 2_000, swipeSince = false))
  }

  @Test fun loadingRuleNeedsAFreshSwipedToReelAndNoNewSwipe() {
    assertFalse(ReelKeys.stillLoading(reelB, emptySet(), startedBySwipe = false, ageMs = 500, swipeSince = false))
    assertFalse(ReelKeys.stillLoading(reelB, emptySet(), startedBySwipe = true, ageMs = 500, swipeSince = true))
    assertFalse(ReelKeys.stillLoading(reelB, emptySet(), startedBySwipe = true, ageMs = ReelKeys.LOADING_MS + 1, swipeSince = false))
    assertFalse(ReelKeys.stillLoading(reelB, reelA, startedBySwipe = true, ageMs = 500, swipeSince = false))
    assertFalse(ReelKeys.stillLoading(emptySet(), emptySet(), startedBySwipe = true, ageMs = 500, swipeSince = false))
  }

  @Test fun similarity() {
    assertEquals(1.0, ReelKeys.similarity(reelA, reelA), 1e-9)
    assertEquals(0.0, ReelKeys.similarity(reelA, reelB), 1e-9)
    assertEquals(0.5, ReelKeys.similarity(setOf("a", "b", "c"), setOf("a", "b", "d")), 1e-9)
    assertEquals(1.0, ReelKeys.similarity(emptySet(), emptySet()), 1e-9)
  }

  // ---- rewatch ----

  @Test fun reelSeenAMomentAgoIsARewatch() {
    val recent = ReelKeys.RecentList()
    recent.remember("instagram", reelA, end = 1_000)
    assertTrue(recent.seen("instagram", reelA, now = 60_000))
  }

  @Test fun rewatchIsPerApp() {
    val recent = ReelKeys.RecentList()
    recent.remember("instagram", reelA, end = 1_000)
    assertFalse(recent.seen("tiktok", reelA, now = 2_000))
  }

  @Test fun rewatchExpiresAfterTenMinutes() {
    val recent = ReelKeys.RecentList()
    recent.remember("tiktok", reelA, end = 0)
    assertFalse(recent.seen("tiktok", reelA, now = ReelKeys.REWATCH_MS + 1))
  }

  @Test fun sameCreatorAndSongButNewCaptionIsNotARewatch() {
    // Two parts of a series share creator and song: 2 of 4 lines in common, below 0.8.
    val recent = ReelKeys.RecentList()
    recent.remember("tiktok", setOf("creator", "song", "Part 1 of the story"), end = 0)
    assertFalse(recent.seen("tiktok", setOf("creator", "song", "Part 2 of the story"), now = 1_000))
  }

  @Test fun emptyKeyIsNeverRememberedOrMatched() {
    val recent = ReelKeys.RecentList()
    recent.remember("tiktok", emptySet(), end = 0)
    assertEquals(0, recent.size("tiktok"))
    assertFalse(recent.seen("tiktok", emptySet(), now = 1))
  }

  @Test fun onlyTheLastFiveReelsPerAppAreKept() {
    val recent = ReelKeys.RecentList()
    for (i in 1..7) recent.remember("youtube", setOf("reel $i caption"), end = i.toLong())
    assertEquals(ReelKeys.RECENT_KEYS, recent.size("youtube"))
    assertFalse(recent.seen("youtube", setOf("reel 1 caption"), now = 10))
    assertTrue(recent.seen("youtube", setOf("reel 7 caption"), now = 10))
  }

  // ---- surviving a restart ----

  @Test fun recentListSurvivesSaveAndLoad() {
    val recent = ReelKeys.RecentList()
    recent.remember("instagram", reelA, end = 5_000)
    recent.remember("tiktok", reelB, end = 6_000)
    val restored = ReelKeys.RecentList.decode(recent.encode())
    assertTrue(restored.seen("instagram", reelA, now = 7_000))
    assertTrue(restored.seen("tiktok", reelB, now = 7_000))
    assertFalse(restored.seen("tiktok", reelA, now = 7_000))
  }

  @Test fun missingOrBrokenSaveGivesAnEmptyList() {
    assertEquals(0, ReelKeys.RecentList.decode(null).size("tiktok"))
    assertEquals(0, ReelKeys.RecentList.decode("").size("tiktok"))
    assertEquals(0, ReelKeys.RecentList.decode("{not json").size("tiktok"))
    assertEquals(0, ReelKeys.RecentList.decode("{\"tiktok\":[{\"k\":5}]}").size("tiktok"))
  }
}
