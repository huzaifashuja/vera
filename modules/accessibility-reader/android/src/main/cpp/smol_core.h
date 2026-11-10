// Scores one video with SmolVLM2 through llama.cpp. No Android code here, so it can be tested on a computer.
#pragma once

#include <cstdint>
#include <string>
#include <vector>

struct SmolCore;

/** Loads both GGUF files. Returns null and sets [error] on failure. */
SmolCore* smol_load(
    const char* model_path,
    const char* mmproj_path,
    int threads,
    int n_ctx,
    int image_max_tokens,
    std::string& error);

/**
 * Asks [questions] about one screenshot, which is encoded only once. [rgb] may be null for text only.
 * Returns JSON: {"encodeMs":1,"imageTokens":1,"answers":[{"ms":1,"top":[["yes",-0.1],["no",-2.3]]}]}
 * where "top" is the most likely first tokens of the answer. Empty string and [error] on failure.
 */
std::string smol_score(
    SmolCore* core,
    const uint8_t* rgb,
    uint32_t width,
    uint32_t height,
    const std::vector<std::string>& questions,
    std::string& error);

void smol_free(SmolCore* core);
