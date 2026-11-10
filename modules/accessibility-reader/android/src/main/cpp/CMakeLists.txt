# llama.cpp with its vision library, for SmolVLM2. The first build downloads the pinned source once.
cmake_minimum_required(VERSION 3.22.1)

# Always optimised, including in debug builds of the app: unoptimised inference is unusably slow.
set(CMAKE_BUILD_TYPE Release CACHE STRING "" FORCE)

project(sukoon_llama C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TOOLS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_COMMON OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_APP OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_MTMD ON CACHE BOOL "" FORCE)
set(LLAMA_OPENSSL OFF CACHE BOOL "" FORCE)
set(LLAMA_SUBPROCESS OFF CACHE BOOL "" FORCE)
set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_CPU_ARM_ARCH "armv8.2-a+dotprod+fp16" CACHE STRING "" FORCE)

include(FetchContent)
FetchContent_Declare(
  llama_cpp
  URL https://github.com/ggml-org/llama.cpp/archive/a0ad695cb212db3850f163121ddc687513448d42.tar.gz
  URL_HASH SHA256=a72a6de17ebaed24fa7334683530e6c2d24bd7818bbeff4b8d6a3e8e7465c10e
)
FetchContent_MakeAvailable(llama_cpp)

add_library(sukoon_llama SHARED smol_core.cpp sukoon_llama.cpp)
target_link_libraries(sukoon_llama PRIVATE mtmd llama ggml log)
# Android 15 devices can use 16 KB memory pages.
target_link_options(sukoon_llama PRIVATE "-Wl,-z,max-page-size=16384")
