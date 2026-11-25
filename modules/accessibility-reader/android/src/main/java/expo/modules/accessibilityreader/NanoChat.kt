package expo.modules.accessibilityreader

import android.content.Context
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.InferenceSource
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.PublicPreviewAPI
import kotlinx.coroutines.withTimeout

/**
 * Lumi's private replies (src/agent, the "private" route): Gemini Nano on the phone through
 * Firebase AI Logic in ONLY_ON_DEVICE mode. What someone says about how they feel never leaves the
 * phone, so there is no cloud fallback: when Nano cannot run, this throws and the agent answers
 * with a written reply instead. Runs while Vera is on top (the chat screen), as AICore requires.
 */
@OptIn(PublicPreviewAPI::class)
object NanoChat {
  /** Nano's output limit on the phone is about 256 tokens; Lumi's replies are short anyway. */
  private const val MAX_TOKENS = 200
  private const val TIMEOUT_MS = 20_000L

  @Volatile private var model: GenerativeModel? = null
  @Volatile private var modelTokens = 0

  private fun model(ctx: Context, maxTokens: Int): GenerativeModel {
    val tokens = maxTokens.coerceIn(16, MAX_TOKENS)
    model?.takeIf { modelTokens == tokens }?.let { return it }
    if (FirebaseApp.getApps(ctx).isEmpty()) FirebaseApp.initializeApp(ctx)
    // The model name is only used by cloud modes; ONLY_ON_DEVICE never calls the cloud.
    return Firebase.ai(backend = GenerativeBackend.googleAI()).generativeModel(
      modelName = "gemini-3.5-flash-lite",
      onDeviceConfig = OnDeviceConfig(
        mode = InferenceMode.ONLY_ON_DEVICE,
        maxOutputTokens = tokens,
        temperature = 0.6f,
        modelOption = NanoModel.option(ctx)
      )
    ).also {
      model = it
      modelTokens = tokens
    }
  }

  /** Short text from Nano on the phone; throws when Nano is missing, busy or not allowed now. */
  suspend fun generate(ctx: Context, prompt: String, maxTokens: Int): String {
    if (!NanoModel.isReady()) NanoModel.refresh(ctx)
    if (!NanoModel.isReady()) throw IllegalStateException("Gemini Nano is not available on this phone")
    val response = withTimeout(TIMEOUT_MS) { model(ctx.applicationContext, maxTokens).generateContent(prompt) }
    // ONLY_ON_DEVICE never answers from the cloud; checked anyway, so a change in the SDK can never
    // quietly send someone's words off the phone.
    if (response.inferenceSource != InferenceSource.ON_DEVICE) throw IllegalStateException("answer was not on device")
    return response.text?.trim().orEmpty().ifEmpty { throw IllegalStateException("empty answer") }
  }
}
