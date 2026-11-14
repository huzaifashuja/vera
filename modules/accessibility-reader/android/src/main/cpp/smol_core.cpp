#include "smol_core.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstring>
#include <memory>
#include <mutex>
#include <utility>

#include "llama.h"
#include "mtmd-helper.h"
#include "mtmd.h"

namespace {

constexpr int TOP_TOKENS = 20;

// Written as text so the model's own markers are read as special tokens. On-screen text never is.
constexpr const char* BOS = "<|im_start|>";
constexpr const char* TURN_END = "<end_of_utterance>\nAssistant:";

std::mutex log_mutex;
std::string last_log_error;

void on_log(ggml_log_level level, const char* text, void*) {
  if (level != GGML_LOG_LEVEL_ERROR || text == nullptr) return;
  std::lock_guard<std::mutex> lock(log_mutex);
  last_log_error = text;
}

std::string with_log_detail(const std::string& message) {
  std::lock_guard<std::mutex> lock(log_mutex);
  return last_log_error.empty() ? message : message + ": " + last_log_error;
}

void init_backend_once() {
  static std::once_flag once;
  std::call_once(once, [] {
    llama_log_set(on_log, nullptr);
    mtmd_helper_log_set(on_log, nullptr);
    llama_backend_init();
  });
}

long long now_ms() {
  using namespace std::chrono;
  return duration_cast<milliseconds>(steady_clock::now().time_since_epoch()).count();
}

std::vector<llama_token> tokenize(const llama_vocab* vocab, const std::string& text, bool parse_special) {
  auto len = static_cast<int32_t>(text.size());
  std::vector<llama_token> tokens(static_cast<size_t>(len) + 8);
  int32_t n = llama_tokenize(vocab, text.c_str(), len, tokens.data(), static_cast<int32_t>(tokens.size()), false, parse_special);
  if (n < 0) {
    tokens.resize(static_cast<size_t>(-n));
    n = llama_tokenize(vocab, text.c_str(), len, tokens.data(), static_cast<int32_t>(tokens.size()), false, parse_special);
  }
  tokens.resize(static_cast<size_t>(std::max(n, 0)));
  return tokens;
}

/** A token as JSON string content. Only ASCII is kept: answers are English words and JNI needs valid text. */
std::string piece_json(const llama_vocab* vocab, llama_token token) {
  char buf[64];
  int32_t n = llama_token_to_piece(vocab, token, buf, sizeof(buf), 0, false);
  std::string out;
  for (int32_t i = 0; i < n; i++) {
    auto c = static_cast<unsigned char>(buf[i]);
    if (c == '"' || c == '\\') {
      out += '\\';
      out += static_cast<char>(c);
    } else if (c >= 0x20 && c < 0x7f) {
      out += static_cast<char>(c);
    }
  }
  return out;
}

std::string top_tokens_json(const llama_vocab* vocab, const float* logits) {
  int32_t n_vocab = llama_vocab_n_tokens(vocab);
  double best = logits[0];
  for (int32_t i = 1; i < n_vocab; i++) best = std::max(best, static_cast<double>(logits[i]));
  double sum = 0;
  for (int32_t i = 0; i < n_vocab; i++) sum += std::exp(static_cast<double>(logits[i]) - best);
  double log_sum = std::log(sum) + best;

  std::vector<llama_token> order(static_cast<size_t>(n_vocab));
  for (int32_t i = 0; i < n_vocab; i++) order[static_cast<size_t>(i)] = i;
  int32_t keep = std::min(TOP_TOKENS, n_vocab);
  std::partial_sort(order.begin(), order.begin() + keep, order.end(), [&](llama_token a, llama_token b) {
    return logits[a] > logits[b];
  });

  std::string out = "[";
  for (int32_t i = 0; i < keep; i++) {
    llama_token token = order[static_cast<size_t>(i)];
    if (i > 0) out += ',';
    out += "[\"" + piece_json(vocab, token) + "\"," + std::to_string(static_cast<double>(logits[token]) - log_sum) + "]";
  }
  return out + "]";
}

struct ChunksDeleter {
  void operator()(mtmd_input_chunks* c) const { mtmd_input_chunks_free(c); }
};
struct BitmapDeleter {
  void operator()(mtmd_bitmap* b) const { mtmd_bitmap_free(b); }
};

}  // namespace

struct SmolCore {
  llama_model* model = nullptr;
  llama_context* ctx = nullptr;
  mtmd_context* vision = nullptr;
  const llama_vocab* vocab = nullptr;
};

void smol_free(SmolCore* core) {
  if (core == nullptr) return;
  if (core->vision != nullptr) mtmd_free(core->vision);
  if (core->ctx != nullptr) llama_free(core->ctx);
  if (core->model != nullptr) llama_model_free(core->model);
  delete core;
}

SmolCore* smol_load(
    const char* model_path,
    const char* mmproj_path,
    int threads,
    int n_ctx,
    int image_max_tokens,
    std::string& error) {
  init_backend_once();
  {
    std::lock_guard<std::mutex> lock(log_mutex);
    last_log_error.clear();
  }
  std::unique_ptr<SmolCore, decltype(&smol_free)> core(new SmolCore(), smol_free);

  llama_model_params model_params = llama_model_default_params();
  model_params.n_gpu_layers = 0;
  core->model = llama_model_load_from_file(model_path, model_params);
  if (core->model == nullptr) {
    error = with_log_detail("could not load the language model");
    return nullptr;
  }
  core->vocab = llama_model_get_vocab(core->model);

  llama_context_params ctx_params = llama_context_default_params();
  ctx_params.n_ctx = static_cast<uint32_t>(n_ctx);
  ctx_params.n_batch = 512;
  ctx_params.n_threads = threads;
  ctx_params.n_threads_batch = threads;
  ctx_params.no_perf = true;
  core->ctx = llama_init_from_model(core->model, ctx_params);
  if (core->ctx == nullptr) {
    error = with_log_detail("could not create the model context");
    return nullptr;
  }

  mtmd_context_params vision_params = mtmd_context_params_default();
  vision_params.use_gpu = false;
  vision_params.print_timings = false;
  vision_params.n_threads = threads;
  vision_params.warmup = false;
  vision_params.image_max_tokens = image_max_tokens;
  core->vision = mtmd_init_from_file(mmproj_path, core->model, vision_params);
  if (core->vision == nullptr) {
    error = with_log_detail("could not load the vision model");
    return nullptr;
  }
  return core.release();
}

std::string smol_score(
    SmolCore* core,
    const std::vector<SmolImage>& images,
    const std::vector<std::string>& questions,
    std::string& error) {
  if (core == nullptr) {
    error = "model is not loaded";
    return "";
  }
  llama_memory_t memory = llama_get_memory(core->ctx);
  llama_memory_clear(memory, true);

  std::vector<std::unique_ptr<mtmd_bitmap, BitmapDeleter>> owned;
  std::vector<const mtmd_bitmap*> views;
  owned.reserve(images.size());
  views.reserve(images.size());
  for (const auto& image : images) {
    if (image.rgb == nullptr) {
      error = "could not read the screenshot";
      return "";
    }
    mtmd_bitmap* raw = mtmd_bitmap_init(image.width, image.height, image.rgb);
    if (raw == nullptr) {
      error = "could not read the screenshot";
      return "";
    }
    owned.emplace_back(raw);
    views.push_back(raw);
  }

  // Same turn layout as the model's chat template: no space after "User:" when an image follows.
  std::string prefix = BOS;
  if (views.empty()) {
    prefix += "User: ";
  } else {
    prefix += "User:";
    for (size_t i = 0; i < views.size(); i++) prefix += mtmd_default_marker();
  }
  mtmd_input_text input{};
  input.text = prefix.c_str();
  input.text_len = prefix.size();
  input.add_special = false;
  input.parse_special = true;

  std::unique_ptr<mtmd_input_chunks, ChunksDeleter> chunks(mtmd_input_chunks_init());
  if (mtmd_tokenize(
          core->vision,
          chunks.get(),
          &input,
          views.empty() ? nullptr : views.data(),
          views.size()) != 0) {
    error = with_log_detail("could not prepare the screenshot");
    return "";
  }

  auto batch_size = static_cast<int32_t>(llama_n_batch(core->ctx));
  long long started = now_ms();
  llama_pos image_end = 0;
  if (mtmd_helper_eval_chunks(core->vision, core->ctx, chunks.get(), 0, 0, batch_size, false, &image_end) != 0) {
    error = with_log_detail("could not encode the screenshot");
    return "";
  }
  long long encode_ms = now_ms() - started;

  std::vector<llama_token> turn_end = tokenize(core->vocab, TURN_END, true);
  auto context_size = static_cast<llama_pos>(llama_n_ctx(core->ctx));

  std::string answers;
  for (size_t i = 0; i < questions.size(); i++) {
    long long question_started = now_ms();
    // Back to just after the image, so every question reuses it.
    llama_memory_seq_rm(memory, 0, image_end, -1);

    std::vector<llama_token> tokens = tokenize(core->vocab, questions[i], false);
    tokens.insert(tokens.end(), turn_end.begin(), turn_end.end());
    if (image_end + static_cast<llama_pos>(tokens.size()) >= context_size) {
      error = "the question is too long for the model context";
      return "";
    }
    // Long text is decoded in pieces; only the final piece needs its logits.
    for (size_t at = 0; at < tokens.size(); at += static_cast<size_t>(batch_size)) {
      size_t n = std::min(tokens.size() - at, static_cast<size_t>(batch_size));
      if (llama_decode(core->ctx, llama_batch_get_one(tokens.data() + at, static_cast<int32_t>(n))) != 0) {
        error = with_log_detail("the model could not read the question");
        return "";
      }
    }
    const float* logits = llama_get_logits_ith(core->ctx, -1);
    if (logits == nullptr) {
      error = "the model returned no answer";
      return "";
    }
    if (i > 0) answers += ',';
    answers += "{\"ms\":" + std::to_string(now_ms() - question_started) + ",\"top\":" + top_tokens_json(core->vocab, logits) + "}";
  }

  size_t image_tokens = 0;
  for (size_t i = 0; i < mtmd_input_chunks_size(chunks.get()); i++) {
    const mtmd_input_chunk* chunk = mtmd_input_chunks_get(chunks.get(), i);
    if (mtmd_input_chunk_get_type(chunk) == MTMD_INPUT_CHUNK_TYPE_IMAGE) image_tokens += mtmd_input_chunk_get_n_tokens(chunk);
  }
  return "{\"encodeMs\":" + std::to_string(encode_ms) + ",\"imageTokens\":" + std::to_string(image_tokens) + ",\"answers\":[" + answers + "]}";
}
