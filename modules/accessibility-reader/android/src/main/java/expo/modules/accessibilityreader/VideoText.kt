package expo.modules.accessibilityreader

/**
 * Cleans what the accessibility tree and OCR give us before it is classified or counted.
 *
 * The apps expose a lot of chrome ("Like number is 49256", "Subscribe to @x", "Double tap to play
 * or pause", tab names). Left in, it dominates the text the model reads and makes it guess.
 * We also see screens that are not videos at all (login prompts, onboarding, menus, story trays);
 * those must not be labelled or counted toward the daily video limit.
 */
object VideoText {
  /** Text that proves we are on a short video, per app. */
  // Only the short-video players count: Instagram's Reels viewer and YouTube Shorts. Feed posts,
  // photos, carousels and ordinary long videos are stored for review but never counted.
  private val VIDEO_MARKERS = mapOf(
    // The Reels viewer labels each reel "Reel by x. Double-tap to play or pause." Older versions
    // of the app wrote it without the hyphen.
    "instagram" to listOf("double-tap to play or pause", "double tap to play or pause"),
    "youtube" to listOf(
      // Buttons only the Shorts player has.
      "remix this short", "see more videos using this sound",
      // Live streams appear in the Shorts feed and are watched like a short.
      "tap to watch live"
    ),
    // TikTok, and TikTok Lite (which labels its like, comment and share buttons "common iv content").
    "tiktok" to listOf(
      "like video", "read or add comments", "share video", "add or remove this video from favorites",
      "common iv content"
    )
  )

  /** Items in the feed that are not videos: photo posts and galleries. */
  private val NOT_VIDEO_MARKERS = mapOf(
    "youtube" to listOf("image attachment"),
    // Home feed posts (the feed shows parts of two posts at once, so a suggested reel's text can
    // mix with a photo's): anything from the feed is not the Reels viewer.
    "instagram" to listOf("posted a photo", "posted a carousel", "posted a video", "photo by", "suggested reel by")
  )

  private val CHROME = listOf(
    Regex("^profile picture of .*", RegexOption.IGNORE_CASE),
    Regex("^reel by .*", RegexOption.IGNORE_CASE),
    Regex("^(follow|subscribe to|go to channel) .*", RegexOption.IGNORE_CASE),
    Regex("^(the )?(like|comment|reshare|save) number is .*", RegexOption.IGNORE_CASE),
    Regex("^(liked|followed) by .*", RegexOption.IGNORE_CASE),
    Regex("^like this video along with .*", RegexOption.IGNORE_CASE),
    Regex("^view \\d.* comments$", RegexOption.IGNORE_CASE),
    Regex("^(like video|read or add comments|share video)\\..*", RegexOption.IGNORE_CASE),
    Regex("^\\d+ minutes? \\d+ seconds? of .*", RegexOption.IGNORE_CASE),
    Regex("^(reposted|remix this short) .*", RegexOption.IGNORE_CASE),
    Regex("^[\\d.,]+\\s*[kmb]?$", RegexOption.IGNORE_CASE),
    Regex("^.{0,2}$")
  )

  private val CHROME_EXACT = setOf(
    "message", "search and explore", "profile", "repost", "more", "seekbar", "share this video",
    "action menu", "see more videos using this sound", "comments disabled", "view likes", "tune",
    "create a reel", "video", "community", "following", "for you", "friends", "inbox", "home",
    "add or remove this video from favorites.", "double tap to play or pause", "double-tap to play or pause",
    "reels", "use template",
    "watch music video", "send message", "send message or reaction", "like story", "post", "image attachment",
    "youtube", "instagram", "tiktok", "shorts", "subscribe", "follow", "learn more", "sponsored", "ad",
    // TikTok buttons when no count follows ("Like video. 12K likes" is matched above)
    "like video", "read or add comments", "share video",
    // TikTok Lite
    "common iv content", "see more", "explore", "me", "search", "creative home plus", "explore topics you love",
    // YouTube / Instagram player chrome
    "navigate up", "more actions", "search", "you", "create", "subscriptions", "turn sound on", "add to saved",
    "audio is muted", "tap to unmute", "remix this short", "save music",
    // Instagram Lite
    "direct", "... more", "see your algorithm", "likes"
  ) + ContentSignals.PLATFORM_AD_LABELS // the platforms' advert labels are chrome too, in every language

  /** App interface text (tabs, buttons, counters) rather than anything about the video itself. */
  fun isChrome(text: String): Boolean {
    val t = text.trim().removeSuffix("…").removeSuffix("...").trim()
    return t.isEmpty() || t.lowercase() in CHROME_EXACT || CHROME.any { it.matches(t) }
  }

  fun isVideo(app: String, texts: List<String>): Boolean {
    val markers = VIDEO_MARKERS[app] ?: return true
    val all = texts.joinToString("\n").lowercase()
    if (NOT_VIDEO_MARKERS[app]?.any { all.contains(it) } == true) return false
    if (app == "instagram" && isInstagramLiteReel(texts)) return true
    // A picture reel (one still image with sound and text) has no play/pause label, but the Reels
    // viewer still names it "Reel by x". Captures show that label only in the Reels viewer, never
    // in the home feed (which says "suggested reel by", caught above).
    if (app == "instagram" && texts.any { it.trim().startsWith("reel by ", ignoreCase = true) }) return true
    return markers.any { all.contains(it) }
  }

  /** Sheets and prompts that can pop up inside a feed. They are never a picture post. */
  private val DIALOG_WORDS = listOf(
    "not interested", "why did you skip", "bottom sheet", "terms of service", "log in", "sign up",
    "get notified", "allow", "cancel", "continue", "try again", "close"
  )

  /**
   * A picture post inside the video feed (TikTok photo posts, still-image reels): one image with
   * sound and a caption, so none of the player's video labels are there. It counts as a video when
   * it sits between two swipes right after a video, the screenshots did not change, it has text of
   * its own, it is not a known non-video screen and it is not a sheet or prompt.
   */
  fun isPictureInFeed(
    app: String,
    texts: List<String>,
    ocr: List<String>,
    boundedBySwipes: Boolean,
    previousWasVideo: Boolean,
    framesSeen: Int,
    cuts: Int
  ): Boolean {
    // framesSeen can be 0: screenshots only start 1 s into a reel (CaptureSession.FRAME_DELAY_MS).
    if (!boundedBySwipes || !previousWasVideo || cuts > 0) return false
    if (VIDEO_MARKERS[app] == null) return false
    val all = texts.joinToString("\n").lowercase()
    if (NOT_VIDEO_MARKERS[app]?.any { all.contains(it) } == true) return false
    val dialog = texts.any { raw ->
      val t = raw.trim().lowercase()
      DIALOG_WORDS.any { w -> t == w || (t.startsWith("$w ") && t.length < 40) || t.startsWith("why did you skip") }
    }
    if (dialog) return false
    return content(texts, ocr).length >= 12
  }

  private val COUNTER = Regex("^[\\d.,]+\\s*[KMB]?$", RegexOption.IGNORE_CASE)
  private val LITE_NOT_REEL = setOf("followers", "following", "posts", "edit profile", "share profile", "messages")

  /**
   * Instagram Lite has no "Double tap to play or pause" label. Its tab bar says "Direct" (the full
   * app says "Message"), its home feed exposes no text at all, and a reel shows its like and
   * comment counts. Profile-like screens (followers, posts) are excluded.
   */
  private fun isInstagramLiteReel(texts: List<String>): Boolean {
    val lines = texts.map { it.trim() }
    if ("Direct" !in lines || "Message" in lines) return false
    if (lines.any { it.lowercase() in LITE_NOT_REEL }) return false
    // A like count, or "Likes" when the creator hides the count, or a folded caption.
    return lines.any { COUNTER.matches(it) || it == "... more" || it == "Likes" }
  }

  /**
   * The platform's own advert label on a line by itself, in any of the app's languages ("Sponsored",
   * "Anzeige", "Sponsorisé", "Publicidad" ...; see ContentSignals.PLATFORM_AD_LABELS).
   */
  fun isAd(texts: List<String>): Boolean =
    texts.any { it.trim().lowercase(java.util.Locale.ROOT) in ContentSignals.PLATFORM_AD_LABELS }

  /** Caption, hashtags, song and on-screen text, without app chrome and duplicates. */
  fun content(texts: List<String>, ocr: List<String>, maxChars: Int = 600): String {
    val seen = LinkedHashSet<String>()
    for (raw in texts + ocr) {
      for (line in raw.split('\n')) {
        val t = line.trim().removeSuffix("…").removeSuffix("...").trim()
        if (t.isEmpty() || t.lowercase() in CHROME_EXACT || CHROME.any { it.matches(t) }) continue
        if (seen.none { it.equals(t, ignoreCase = true) || it.contains(t, ignoreCase = true) }) seen.add(t)
      }
    }
    return seen.joinToString("\n").take(maxChars)
  }
}
