package expo.modules.accessibilityreader

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Made-up samples shaped like what each app exposes (no real captions). */
class VideoTextTest {
  private val liteNav = listOf("Direct", "Search and explore", "Profile")

  @Test fun instagramReelViewerIsVideo() {
    val texts = listOf("Reel by someone. Double tap to play or pause.", "someone", "A caption", "Message", "Profile")
    assertTrue(VideoText.isVideo("instagram", texts))
  }

  @Test fun instagramReelViewerWithHyphenatedLabelIsVideo() {
    val texts = listOf("Reel by someone. Double-tap to play or pause.", "someone", "A caption", "Message", "Profile")
    assertTrue(VideoText.isVideo("instagram", texts))
  }

  @Test fun instagramFeedPhotoIsNotVideo() {
    val texts = listOf("someone posted a photo 1 hour ago", "Double tap to play or pause", "Message")
    assertFalse(VideoText.isVideo("instagram", texts))
  }

  @Test fun instagramFeedPhotoWithHyphenatedLabelIsNotVideo() {
    val texts = listOf("someone posted a photo 1 hour ago", "Double-tap to play or pause", "Message")
    assertFalse(VideoText.isVideo("instagram", texts))
  }

  @Test fun instagramFeedWithoutThePlayerLabelIsNotVideo() {
    assertFalse(VideoText.isVideo("instagram", listOf("Instagram Home feed", "reels tray container", "Message", "Profile")))
  }

  @Test fun instagramInterfaceTextIsLeftOutOfTheContent() {
    val texts = listOf(
      "Reel by someone. Double-tap to play or pause.",
      "Double-tap to play or pause",
      "The like number is 1234View likes",
      "Comment number is 56View comments",
      "A caption"
    )
    assertEquals("A caption", VideoText.content(texts, emptyList()))
  }

  @Test fun instagramLiteReelIsVideo() {
    val texts = listOf("some.creator", "Song name  •  Artist", "A caption #fun... more", "... more", "12.3K", "410") + liteNav
    assertTrue(VideoText.isVideo("instagram", texts))
  }

  @Test fun instagramLiteReelWithOnlyCountsIsVideo() {
    assertTrue(VideoText.isVideo("instagram", listOf("some.creator", "2.2K", "3.3K") + liteNav))
  }

  @Test fun instagramLiteReelWithHiddenLikesIsVideo() {
    assertTrue(VideoText.isVideo("instagram", listOf("some.creator", "A caption", "Likes") + liteNav))
  }

  @Test fun instagramLiteProfileIsNotVideo() {
    val texts = listOf("some.creator", "120", "posts", "4.1K", "followers", "88", "following", "Edit profile") + liteNav
    assertFalse(VideoText.isVideo("instagram", texts))
  }

  @Test fun instagramLiteEmptyScreenIsNotVideo() {
    assertFalse(VideoText.isVideo("instagram", emptyList()))
    assertFalse(VideoText.isVideo("instagram", liteNav))
  }

  @Test fun fullInstagramNavIsNotMistakenForLite() {
    assertFalse(VideoText.isVideo("instagram", listOf("someone", "12.3K", "Message", "Search and explore", "Profile")))
  }

  @Test fun liteChromeIsStrippedFromContent() {
    val content = VideoText.content(listOf("some.creator", "A caption", "... more", "12.3K") + liteNav, emptyList())
    assertEquals("some.creator\nA caption", content)
  }

  @Test fun youtubeShortsAndImagePosts() {
    assertTrue(VideoText.isVideo("youtube", listOf("A short", "Remix this Short along with @x")))
    assertFalse(VideoText.isVideo("youtube", listOf("Image attachment", "A post", "Remix this Short")))
    assertTrue(VideoText.isVideo("youtube", listOf("LIVE", "Tap to watch live")))
  }

  @Test fun instagramPictureReelWithoutPlayLabelIsVideo() {
    val texts = listOf("Reel by someone", "Profile picture of someone", "someone", "A caption over a photo", "Message")
    assertTrue(VideoText.isVideo("instagram", texts))
  }

  @Test fun instagramSuggestedReelInHomeFeedStaysNotVideo() {
    val texts = listOf("Suggested reel by someone", "Reel by someone", "A caption", "Message")
    assertFalse(VideoText.isVideo("instagram", texts))
  }

  private fun picture(
    texts: List<String>,
    app: String = "tiktok",
    bounded: Boolean = true,
    prevVideo: Boolean = true,
    framesSeen: Int = 3,
    cuts: Int = 0
  ) = VideoText.isPictureInFeed(app, texts, emptyList(), bounded, prevVideo, framesSeen, cuts)

  @Test fun stillPictureBetweenVideosCounts() {
    assertTrue(picture(listOf("some.creator", "when the weekend finally hits #relatable", "For You", "Inbox")))
  }

  @Test fun pictureNeedsSwipesAPreviousVideoAndAStillImage() {
    val texts = listOf("some.creator", "when the weekend finally hits #relatable")
    assertFalse(picture(texts, bounded = false))
    assertFalse(picture(texts, prevVideo = false))
    assertFalse(picture(texts, cuts = 1))
    // A quick look has no screenshot yet; the other checks still decide.
    assertTrue(picture(texts, framesSeen = 0))
  }

  @Test fun sheetsAndPromptsAreNotPictures() {
    assertFalse(picture(listOf("Why did you skip this video?", "Not interested", "Too laggy", "For You")))
    assertFalse(picture(listOf("Stay updated", "We'll send you updates on content", "Get notified", "Bottom sheet")))
  }

  @Test fun knownNonVideoScreensAndThinTextAreNotPictures() {
    assertFalse(picture(listOf("Image attachment", "A long community post caption"), app = "youtube"))
    assertFalse(picture(listOf("ok")))
  }

  @Test fun adsAreDetected() {
    assertTrue(VideoText.isAd(listOf("Brand", "Sponsored")))
    assertTrue(VideoText.isAd(listOf("Jaan Collection", "Ad")))
    assertFalse(VideoText.isAd(listOf("Adventure time")))
  }
}
