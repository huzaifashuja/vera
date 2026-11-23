package expo.modules.accessibilityreader

import java.util.Locale

/**
 * What a video is, beyond brainrot and AI-made: its mood, whether it informs, whether it is an
 * advert, whether it is clickbait, and whether it pushes the viewer to buy or spend. Each is
 * true, false, or null when unknown. Pure Kotlin (no Android types), unit tested in
 * ContentSignalsTest.
 *
 *   sentiment      positive, negative or neutral: how it tends to leave the viewer feeling
 *   informational  teaches or informs (how-to, explainer, news, facts)
 *   ad             an advert or paid promotion (the platform's Sponsored label, #ad, paid partnership)
 *   clickbait      hooks with an exaggerated or withheld promise ("you won't believe", "wait for the end")
 *   shopping       pushes to buy or spend (discount codes, "link in bio", shop now, hauls, prices)
 *
 * Every video gets an instant guess from its text ([fromText]); Gemini Nano refines it from the
 * text and a screenshot ([merge]). Rules only ever say yes: no keyword is not evidence of no.
 */
data class ContentSignals(
  val sentiment: String? = null,
  val informational: Boolean? = null,
  val ad: Boolean? = null,
  val clickbait: Boolean? = null,
  val shopping: Boolean? = null
) {
  /** The model's answer over this (rules) guess. An explicit ad label always stays an ad. */
  fun merge(model: ContentSignals?): ContentSignals {
    if (model == null) return this
    return ContentSignals(
      sentiment = model.sentiment ?: sentiment,
      informational = model.informational ?: informational,
      ad = if (ad == true) true else model.ad ?: ad,
      clickbait = model.clickbait ?: clickbait,
      shopping = model.shopping ?: shopping
    )
  }

  /** Daily flags this video adds to (see NativeStore.daily_flags). */
  fun flags(): List<String> = listOfNotNull(
    if (sentiment == POSITIVE) POSITIVE else null,
    if (sentiment == NEGATIVE) NEGATIVE else null,
    if (informational == true) "informational" else null,
    if (ad == true) "ad" else null,
    if (clickbait == true) "clickbait" else null,
    if (shopping == true) "shopping" else null
  )

  /** Compact form for the label cache: "positive|y|n|-|y". */
  fun encode(): String = listOf(sentiment ?: "-", yn(informational), yn(ad), yn(clickbait), yn(shopping)).joinToString("|")

  companion object {
    const val POSITIVE = "positive"
    const val NEGATIVE = "negative"
    const val NEUTRAL = "neutral"
    val SENTIMENTS = listOf(POSITIVE, NEGATIVE, NEUTRAL)
    val UNKNOWN = ContentSignals()

    private fun yn(b: Boolean?) = when (b) { true -> "y"; false -> "n"; null -> "-" }
    private fun ynOf(s: String?) = when (s) { "y" -> true; "n" -> false; else -> null }

    fun decode(raw: String?): ContentSignals? {
      val p = raw?.split('|') ?: return null
      if (p.size != 5) return null
      return ContentSignals(p[0].takeIf { it in SENTIMENTS }, ynOf(p[1]), ynOf(p[2]), ynOf(p[3]), ynOf(p[4]))
    }

    // ---- instant rules ---------------------------------------------------------------------------
    // English plus the main European languages the app ships to (German, French, Spanish, Italian,
    // Dutch, Portuguese, Polish). Hashtags match as whole tags, phrases anywhere, single words as
    // whole words.

    /**
     * The platforms' own advert labels, alone on a line (accessibility text). These mark a paid
     * placement, which the app stores but does not count as a watched video. A creator's own
     * disclosure ("Paid partnership", "Werbung") is a real video and is matched by [AD] instead.
     */
    val PLATFORM_AD_LABELS = setOf(
      "ad", "sponsored", "promoted",
      "anzeige", "gesponsert",
      "sponsorisé", "sponsorise", "publicité", "publicite",
      "patrocinado", "publicidad", "anuncio",
      "sponsorizzato", "pubblicità",
      "gesponsord", "advertentie",
      "sponsorowane", "reklama"
    )

    private val DISCLOSURE_LABELS = setOf(
      "paid partnership", "bezahlte partnerschaft", "werbung", "partenariat rémunéré", "colaboración pagada",
      "partnership retribuita", "betaalde samenwerking", "parceria paga", "płatna współpraca"
    )

    private val AD = listOf(
      "#ad", "#ads", "#advert", "#advertisement", "#sponsored", "#sponsor", "#paidpartnership", "#partner",
      "#werbung", "werbung", "#anzeige", "#pub", "#publicité", "#sponsorisé", "#publicidad", "#patrocinado", "#publi",
      "#pubblicità", "#adv", "#reclame", "#gesponsord", "#samenwerking", "#reklama", "#współpraca",
      "sponsored by", "paid partnership", "paid promotion", "in partnership with", "thanks to our sponsor",
      "this video is sponsored", "bezahlte partnerschaft", "unbezahlte werbung", "in zusammenarbeit mit",
      "partenariat rémunéré", "en partenariat avec", "colaboración pagada", "en colaboración con",
      "partnership retribuita", "in collaborazione con", "betaalde samenwerking", "parceria paga",
      "płatna współpraca"
    )

    private val SHOPPING = listOf(
      "shop now", "buy now", "order now", "get yours", "link in bio", "link in my bio", "use code", "use my code",
      "discount code", "promo code", "coupon", "add to cart", "limited time offer", "limited stock", "sold out",
      "free shipping", "black friday", "cyber monday", "amazon finds", "must have", "must-have", "on sale",
      "tiktok shop", "#tiktokshop", "#tiktokmademebuyit", "#amazonfinds", "#founditonamazon", "#haul", "#affiliate",
      "#sale", "#deal", "#deals", "#shopping", "rabattcode", "gutscheincode", "jetzt kaufen", "link in der bio",
      "code promo", "lien en bio", "acheter maintenant", "código de descuento", "compra ahora", "enlace en la bio",
      "codice sconto", "acquista ora", "kortingscode", "nu kopen", "cupom", "compre agora",
      "kod rabatowy", "kup teraz"
    )
    private val SHOPPING_WORDS = listOf("haul", "discount", "affiliate", "unboxing", "rabatt", "angebot", "soldes", "rebajas", "saldi", "korting")
    /** A price: 19,99 €, €20, £5, $9.99, 20 EUR. */
    private val PRICE = Regex("""(?:[€£$]\s?\d+(?:[.,]\d{1,2})?|\b\d+(?:[.,]\d{1,2})?\s?(?:€|£|eur\b|euro\b|gbp\b))""")
    private val PERCENT_OFF = Regex("""\b\d{1,2}\s?%\s?(?:off|rabatt|de réduction|de descuento|di sconto|korting)\b""")

    private val CLICKBAIT_STRONG = listOf(
      "you won't believe", "you wont believe", "wait for it", "wait till the end", "wait until the end",
      "wait for the end", "watch till the end", "watch until the end", "stay till the end", "watch to the end",
      "nobody talks about", "no one talks about", "they don't want you to know", "doctors hate", "what happens next",
      "this will blow your mind", "you need to see this", "99% of people", "most people don't know", "not clickbait",
      "gone wrong", "you're doing it wrong", "youre doing it wrong", "the truth about", "this changed everything",
      "bis zum ende", "warte bis zum ende", "du wirst es nicht glauben", "regarde jusqu'à la fin", "attends la fin",
      "vous n'allez pas croire", "espera al final", "no vas a creer", "aspetta la fine", "non ci crederai",
      "wacht tot het einde", "espera até o final", "poczekaj do końca"
    )
    private val CLICKBAIT_WEAK = listOf("shocking", "insane", "unbelievable", "secret", "omg", "crazy", "part 2", "😱", "🤯", "!!!", "???")

    private val INFO = listOf(
      "how to", "tutorial", "explained", "explainer", "step by step", "did you know", "here's why",
      "here is why", "the reason why", "research shows", "study finds", "according to", "breaking news", "fact check",
      "tips for", "tips to", "#learnontiktok", "#edutok", "#education", "#tutorial", "#howto", "#tips", "#science",
      "#history", "#news", "anleitung", "erklärt", "wusstest du", "tipps", "tuto", "astuce", "expliqué", "le saviez-vous",
      "cómo hacer", "explicado", "sabías que", "consejos", "come fare", "spiegato", "lo sapevi", "consigli",
      "uitgelegd", "wist je dat", "como fazer", "você sabia", "jak zrobić", "czy wiesz"
    )
    private val INFO_WORDS = listOf("recipe", "lesson", "facts", "guide", "learn", "science", "history", "news", "rezept", "recette", "receta", "ricetta", "recept")

    private val POSITIVE_WORDS = listOf(
      "wholesome", "kindness", "grateful", "gratitude", "heartwarming", "inspiring", "uplifting", "peaceful",
      "healing", "good news", "proud of you", "you got this", "faith in humanity", "made my day", "so happy",
      "beautiful", "love this", "cozy", "cosy", "dankbar", "glücklich", "wunderschön", "heureux", "magnifique",
      "feliz", "precioso", "felice", "bellissimo", "gelukkig", "prachtig", "❤️", "🥰", "😊", "🙏"
    )
    private val NEGATIVE_WORDS = listOf(
      "sad", "depressed", "lonely", "crying", "heartbreak", "heartbroken", "rage", "outrage", "fight", "drama",
      "exposed", "disaster", "war", "killed", "attack", "tragic", "tragedy", "worst", "scam", "hate", "toxic",
      "furious", "disgusting", "traurig", "wütend", "krieg", "triste", "guerre", "colère", "guerra", "rabbia",
      "verdrietig", "oorlog", "💔", "😡", "😢", "😭"
    )

    /** Instant guess from the caption and on-screen text. */
    fun fromText(texts: List<String>, ocr: List<String> = emptyList()): ContentSignals {
      val all = (texts + ocr).joinToString("\n").lowercase(Locale.ROOT)
      if (all.isBlank()) return UNKNOWN
      val platformAd = texts.any { it.trim().lowercase(Locale.ROOT) in PLATFORM_AD_LABELS }
      // Creator disclosures on a line of their own (Instagram's "Paid partnership" row).
      val disclosure = texts.any { it.trim().lowercase(Locale.ROOT) in DISCLOSURE_LABELS }
      val ad = platformAd || disclosure || AD.any { has(all, it) }
      val shopping = SHOPPING.any { has(all, it) } || SHOPPING_WORDS.any { word(all, it) } ||
        PRICE.containsMatchIn(all) || PERCENT_OFF.containsMatchIn(all)
      val weak = CLICKBAIT_WEAK.count { if (it.any { c -> !c.isLetterOrDigit() && c != ' ' }) all.contains(it) else word(all, it) }
      val clickbait = CLICKBAIT_STRONG.any { all.contains(it) } || weak >= 2
      val info = INFO.any { has(all, it) } || INFO_WORDS.count { word(all, it) } >= 1
      val pos = POSITIVE_WORDS.count { if (it.any { c -> c.code > 0x2000 }) all.contains(it) else has(all, it) }
      val neg = NEGATIVE_WORDS.count { if (it.any { c -> c.code > 0x2000 }) all.contains(it) else has(all, it) }
      val sentiment = when {
        pos > neg -> POSITIVE
        neg > pos -> NEGATIVE
        else -> null
      }
      return ContentSignals(
        sentiment = sentiment,
        informational = if (info) true else null,
        ad = if (ad) true else null,
        clickbait = if (clickbait) true else null,
        shopping = if (shopping) true else null
      )
    }

    private fun has(all: String, term: String): Boolean = when {
      term.startsWith("#") -> Regex("(^|[\\s,.;:!?(])" + Regex.escape(term) + "(?![\\p{L}\\p{N}_])").containsMatchIn(all)
      term.contains(' ') || term.contains('\'') -> all.contains(term)
      else -> word(all, term)
    }

    private fun word(all: String, term: String): Boolean =
      Regex("(^|[^\\p{L}\\p{N}])" + Regex.escape(term) + "([^\\p{L}\\p{N}]|$)").containsMatchIn(all)
  }
}
