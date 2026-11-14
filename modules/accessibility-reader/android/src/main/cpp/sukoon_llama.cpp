// JNI bridge for SmolVlmNative.kt. The work is in smol_core.cpp.
#include <jni.h>

#include <string>
#include <vector>

#include "smol_core.h"

namespace {

void throw_java(JNIEnv* env, const std::string& message) {
  jclass type = env->FindClass("java/lang/IllegalStateException");
  if (type != nullptr) env->ThrowNew(type, message.c_str());
}

std::string to_utf8(JNIEnv* env, jstring value) {
  const char* chars = env->GetStringUTFChars(value, nullptr);
  std::string out(chars);
  env->ReleaseStringUTFChars(value, chars);
  return out;
}

}  // namespace

extern "C" JNIEXPORT jlong JNICALL
Java_expo_modules_accessibilityreader_SmolVlmNative_nativeLoad(
    JNIEnv* env, jobject, jstring model, jstring mmproj, jint threads, jint n_ctx, jint image_max_tokens) {
  std::string error;
  std::string model_path = to_utf8(env, model);
  std::string mmproj_path = to_utf8(env, mmproj);
  SmolCore* core = smol_load(model_path.c_str(), mmproj_path.c_str(), threads, n_ctx, image_max_tokens, error);
  if (core == nullptr) {
    throw_java(env, error);
    return 0;
  }
  return reinterpret_cast<jlong>(core);
}

// Questions arrive as real UTF-8 bytes: captions have emoji, which JNI's own string encoding would mangle.
extern "C" JNIEXPORT jstring JNICALL
Java_expo_modules_accessibilityreader_SmolVlmNative_nativeScore(
    JNIEnv* env, jobject, jlong handle, jobjectArray rgbs, jintArray widths, jintArray heights, jobjectArray questions) {
  std::vector<std::string> asked;
  jsize count = env->GetArrayLength(questions);
  asked.reserve(static_cast<size_t>(count));
  for (jsize i = 0; i < count; i++) {
    auto bytes = static_cast<jbyteArray>(env->GetObjectArrayElement(questions, i));
    jsize len = env->GetArrayLength(bytes);
    std::string text(static_cast<size_t>(len), '\0');
    env->GetByteArrayRegion(bytes, 0, len, reinterpret_cast<jbyte*>(text.data()));
    env->DeleteLocalRef(bytes);
    asked.push_back(std::move(text));
  }

  std::vector<std::vector<uint8_t>> pixels;
  std::vector<SmolImage> images;
  if (rgbs != nullptr) {
    jsize n = env->GetArrayLength(rgbs);
    if (widths == nullptr || heights == nullptr || env->GetArrayLength(widths) != n || env->GetArrayLength(heights) != n) {
      throw_java(env, "the screenshots are missing sizes");
      return nullptr;
    }
    std::vector<jint> w(static_cast<size_t>(n));
    std::vector<jint> h(static_cast<size_t>(n));
    env->GetIntArrayRegion(widths, 0, n, w.data());
    env->GetIntArrayRegion(heights, 0, n, h.data());
    pixels.resize(static_cast<size_t>(n));
    images.reserve(static_cast<size_t>(n));
    for (jsize i = 0; i < n; i++) {
      auto rgb = static_cast<jbyteArray>(env->GetObjectArrayElement(rgbs, i));
      if (rgb == nullptr) {
        throw_java(env, "a screenshot is missing");
        return nullptr;
      }
      jsize len = env->GetArrayLength(rgb);
      if (len != w[static_cast<size_t>(i)] * h[static_cast<size_t>(i)] * 3) {
        env->DeleteLocalRef(rgb);
        throw_java(env, "the screenshot has the wrong size");
        return nullptr;
      }
      pixels[static_cast<size_t>(i)].resize(static_cast<size_t>(len));
      env->GetByteArrayRegion(rgb, 0, len, reinterpret_cast<jbyte*>(pixels[static_cast<size_t>(i)].data()));
      env->DeleteLocalRef(rgb);
      images.push_back(SmolImage{
          pixels[static_cast<size_t>(i)].data(),
          static_cast<uint32_t>(w[static_cast<size_t>(i)]),
          static_cast<uint32_t>(h[static_cast<size_t>(i)])});
    }
  }

  std::string error;
  std::string json = smol_score(reinterpret_cast<SmolCore*>(handle), images, asked, error);
  if (json.empty()) {
    throw_java(env, error);
    return nullptr;
  }
  return env->NewStringUTF(json.c_str());
}

extern "C" JNIEXPORT void JNICALL
Java_expo_modules_accessibilityreader_SmolVlmNative_nativeFree(JNIEnv*, jobject, jlong handle) {
  smol_free(reinterpret_cast<SmolCore*>(handle));
}
