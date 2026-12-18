# On-device models of 상시 상황인식 (always-on awareness — openspec/changes/android-always-on-awareness):
#   Silero VAD  — whisper.cpp's own ggml port (whisper_vad_*), the model bundled in assets/awareness
#   STT         — whisper.cpp (ggml Whisper models, downloaded once — AwarenessModels)
#   light LLM   — llama.cpp (GGUF models, downloaded once), its output held to the clue's JSON by a GBNF grammar
# One ggml for both: llama.cpp's (whisper.cpp syncs its ggml from llama.cpp; whisper's own CMake allows an external ggml — GGML_HOME).
# Sources are fetched at a pinned tag with their SHA-256 (no copy in this repository); the build is always Release (a Debug ggml is
# far too slow to listen with). arm64-v8a only (build.gradle.kts abiFilters) with dotprod + fp16 — OnDevice.supported() checks the CPU
# before the library is loaded, so an older CPU is told 「지원 안 됨」 instead of crashing.
cmake_minimum_required(VERSION 3.22)
project(pgpt_ondevice C CXX)

set(CMAKE_BUILD_TYPE Release CACHE STRING "" FORCE)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

include(FetchContent)
FetchContent_Declare(llama
    URL https://github.com/ggml-org/llama.cpp/archive/refs/tags/b13372.tar.gz
    URL_HASH SHA256=2c589bb69b92a389df7a6700dadcf23580e35e4a257099132b94982aa3342392)
FetchContent_Declare(whisper
    URL https://github.com/ggml-org/whisper.cpp/archive/refs/tags/v1.9.6.tar.gz
    URL_HASH SHA256=7ab15dc88022d2425ad94dcffd8abbf1b6d7018089b4e48d6b40780738e0b445)

set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_CPU_ARM_ARCH "armv8.2-a+dotprod+fp16" CACHE STRING "" FORCE)
set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
set(GGML_LLAMAFILE ON CACHE BOOL "" FORCE)
set(LLAMA_BUILD_COMMON OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_TOOLS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_APP OFF CACHE BOOL "" FORCE)
set(LLAMA_OPENSSL OFF CACHE BOOL "" FORCE)
set(LLAMA_ALL_WARNINGS OFF CACHE BOOL "" FORCE)
FetchContent_MakeAvailable(llama)

# whisper.cpp: only its library source, built against llama.cpp's ggml target (not its own ggml copy — two ggml would clash)
FetchContent_GetProperties(whisper)
if(NOT whisper_POPULATED)
    FetchContent_Populate(whisper)
endif()
add_library(whisper STATIC
    ${whisper_SOURCE_DIR}/src/whisper.cpp
    ${whisper_SOURCE_DIR}/src/aneforge/whisper-aneforge.cpp)
target_include_directories(whisper PUBLIC ${whisper_SOURCE_DIR}/include PRIVATE ${whisper_SOURCE_DIR}/src)
target_compile_definitions(whisper PRIVATE WHISPER_VERSION="1.9.6" GGML_USE_CPU)
target_link_libraries(whisper PUBLIC ggml)

add_library(pgpt_ondevice SHARED ondevice.cpp)
target_compile_options(pgpt_ondevice PRIVATE -O3 -fvisibility=hidden -fvisibility-inlines-hidden)
target_link_options(pgpt_ondevice PRIVATE -Wl,--exclude-libs,ALL)
target_link_libraries(pgpt_ondevice PRIVATE whisper llama ggml log android)
