// JNI of 상시 상황인식 (org.uengine.pgptpro.awareness.OnDevice): three on-device models, nothing leaves the phone.
//   vad*  — Silero VAD (whisper.cpp's ggml port): the speech probability of every 32 ms (512 samples at 16 kHz), the LSTM state kept
//           between calls so a stream is read block by block (whisper_vad_detect_speech_no_reset)
//   stt*  — whisper.cpp: 16 kHz mono float PCM of one speech segment → its text; segments the model itself holds for no speech are left out
//   llm*  — llama.cpp: a system and a user message in the model's own chat template → the answer, held to a GBNF grammar when given;
//           where the answer reaches `probe` (the key of a yes/no field, e.g. 「"clue":」) the model's own probability of true over false is
//           kept (llmProbe) — the weight of its judgment, not a number it wrote
// Text crosses as UTF-8 bytes (a model may write a 4-byte character, which JNI's modified UTF-8 cannot carry).
#include <jni.h>
#include <android/log.h>
#include <string>
#include <vector>
#include <mutex>
#include <algorithm>
#include <cmath>
#include <cstring>
#include "whisper.h"
#include "llama.h"

#define TAG "pgpt-ondevice"
#define LOGW(...) __android_log_print(ANDROID_LOG_WARN, TAG, __VA_ARGS__)
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, TAG, __VA_ARGS__)

// whisper.cpp and llama.cpp log every call at INFO (the VAD every quarter second): only warnings and errors reach logcat
static void quiet_log(enum ggml_log_level level, const char * text, void *) {
    if (level == GGML_LOG_LEVEL_WARN || level == GGML_LOG_LEVEL_ERROR) __android_log_print(ANDROID_LOG_WARN, TAG, "%s", text);
}
static std::once_flag once;
static void init_once() {
    std::call_once(once, [] {
        whisper_log_set(quiet_log, nullptr);
        llama_log_set(quiet_log, nullptr);
        llama_backend_init();
    });
}

static std::string str(JNIEnv * env, jstring s) {
    if (!s) return "";
    const char * c = env->GetStringUTFChars(s, nullptr);
    std::string out(c ? c : "");
    if (c) env->ReleaseStringUTFChars(s, c);
    return out;
}
static jbyteArray bytes(JNIEnv * env, const std::string & s) {
    jbyteArray a = env->NewByteArray((jsize) s.size());
    env->SetByteArrayRegion(a, 0, (jsize) s.size(), reinterpret_cast<const jbyte *>(s.data()));
    return a;
}

extern "C" {

// ---------- VAD ----------
JNIEXPORT jlong JNICALL Java_org_uengine_pgptpro_awareness_OnDevice_vadOpen(JNIEnv * env, jobject, jstring path, jint threads) {
    init_once();
    auto p = whisper_vad_default_context_params();
    p.n_threads = std::max(1, (int) threads);
    p.use_gpu = false;
    auto * v = whisper_vad_init_from_file_with_params(str(env, path).c_str(), p);
    if (!v) { LOGW("vad: model not loaded"); return 0; }
    // the LSTM state is not cleared at init (whisper_vad_detect_speech clears it, the streaming …_no_reset does not): left as it is, the
    // memory's leftovers saturate it and every sound gets the same probability (found on the emulator 2026-12-16 — 0.3487 for anything)
    whisper_vad_reset_state(v);
    return reinterpret_cast<jlong>(v);
}

// → one probability per 512 samples (the last block zero-padded), or null on a failure
JNIEXPORT jfloatArray JNICALL Java_org_uengine_pgptpro_awareness_OnDevice_vadProbs(JNIEnv * env, jobject, jlong h, jfloatArray pcm, jint n) {
    auto * v = reinterpret_cast<whisper_vad_context *>(h);
    if (!v || !pcm || n <= 0) return nullptr;
    std::vector<float> buf(n);
    env->GetFloatArrayRegion(pcm, 0, n, buf.data());
    if (!whisper_vad_detect_speech_no_reset(v, buf.data(), n)) return nullptr;
    const int np = whisper_vad_n_probs(v);
    jfloatArray out = env->NewFloatArray(np);
    env->SetFloatArrayRegion(out, 0, np, whisper_vad_probs(v));
    return out;
}

JNIEXPORT void JNICALL Java_org_uengine_pgptpro_awareness_OnDevice_vadReset(JNIEnv *, jobject, jlong h) {
    if (h) whisper_vad_reset_state(reinterpret_cast<whisper_vad_context *>(h));
}
JNIEXPORT void JNICALL Java_org_uengine_pgptpro_awareness_OnDevice_vadClose(JNIEnv *, jobject, jlong h) {
    if (h) whisper_vad_free(reinterpret_cast<whisper_vad_context *>(h));
}

// ---------- STT ----------
JNIEXPORT jlong JNICALL Java_org_uengine_pgptpro_awareness_OnDevice_sttOpen(JNIEnv * env, jobject, jstring path) {
    init_once();
    auto p = whisper_context_default_params();
    p.use_gpu = false;
    p.flash_attn = true;
    auto * c = whisper_init_from_file_with_params(str(env, path).c_str(), p);
    if (!c) LOGW("stt: model not loaded");
    return reinterpret_cast<jlong>(c);
}

// lang: "ko", "en", "auto" · prompt: words the person's work uses (spellings to prefer), may be empty · noSpeechMax: a segment the model
// holds for no speech above this is left out (Whisper writes a stock sentence over silence or noise)
JNIEXPORT jbyteArray JNICALL Java_org_uengine_pgptpro_awareness_OnDevice_sttRun(JNIEnv * env, jobject, jlong h, jfloatArray pcm, jint n,
        jstring lang, jint threads, jstring prompt, jfloat noSpeechMax) {
    auto * c = reinterpret_cast<whisper_context *>(h);
    if (!c || !pcm || n <= 0) return nullptr;
    std::vector<float> buf(n);
    env->GetFloatArrayRegion(pcm, 0, n, buf.data());
    const std::string l = str(env, lang), pr = str(env, prompt);
    auto p = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    p.n_threads = std::max(1, (int) threads);
    p.language = l.empty() ? "auto" : l.c_str();
    p.translate = false;
    p.no_context = true;
    p.no_timestamps = true;
    p.single_segment = false;
    p.print_progress = false;
    p.print_realtime = false;
    p.print_special = false;
    p.print_timestamps = false;
    p.suppress_blank = true;
    p.suppress_nst = true;
    if (!pr.empty()) p.initial_prompt = pr.c_str();
    if (whisper_full(c, p, buf.data(), n) != 0) return nullptr;
    std::string text;
    const int ns = whisper_full_n_segments(c);
    for (int i = 0; i < ns; i++) {
        if (whisper_full_get_segment_no_speech_prob(c, i) > noSpeechMax) continue;
        text += whisper_full_get_segment_text(c, i);
    }
    return bytes(env, text);
}

JNIEXPORT void JNICALL Java_org_uengine_pgptpro_awareness_OnDevice_sttClose(JNIEnv *, jobject, jlong h) {
    if (h) whisper_free(reinterpret_cast<whisper_context *>(h));
}

// ---------- light LLM ----------
struct Llm {
    llama_model * model = nullptr;
    llama_context * ctx = nullptr;
    const llama_vocab * vocab = nullptr;
    int n_batch = 512;
    float probe = -1.f; // p(true) at the probe key of the last answer, -1 when it did not reach it
};

JNIEXPORT jlong JNICALL Java_org_uengine_pgptpro_awareness_OnDevice_llmOpen(JNIEnv * env, jobject, jstring path, jint nCtx, jint threads) {
    init_once();
    auto mp = llama_model_default_params();
    mp.n_gpu_layers = 0;
    llama_model * m = llama_model_load_from_file(str(env, path).c_str(), mp);
    if (!m) { LOGW("llm: model not loaded"); return 0; }
    auto cp = llama_context_default_params();
    cp.n_ctx = std::max(512, (int) nCtx);
    cp.n_batch = 512;
    cp.n_ubatch = 512;
    cp.n_threads = std::max(1, (int) threads);
    cp.n_threads_batch = std::max(1, (int) threads);
    cp.no_perf = true;
    llama_context * ctx = llama_init_from_model(m, cp);
    if (!ctx) { LOGW("llm: context not made"); llama_model_free(m); return 0; }
    auto * l = new Llm();
    l->model = m; l->ctx = ctx; l->vocab = llama_model_get_vocab(m); l->n_batch = (int) cp.n_batch;
    return reinterpret_cast<jlong>(l);
}

static llama_token first_token(const llama_vocab * v, const char * w) {
    llama_token t[8];
    const int n = llama_tokenize(v, w, (int32_t) strlen(w), t, 8, false, false);
    return n > 0 ? t[0] : -1;
}

// system + user → the answer (at most maxTokens), greedy, held to `grammar` (GBNF, root rule 「root」) when it is not empty
JNIEXPORT jbyteArray JNICALL Java_org_uengine_pgptpro_awareness_OnDevice_llmRun(JNIEnv * env, jobject, jlong h, jstring jsys, jstring juser,
        jstring jgrammar, jint maxTokens, jstring jprobe) {
    auto * l = reinterpret_cast<Llm *>(h);
    if (!l) return nullptr;
    const std::string sys = str(env, jsys), user = str(env, juser), grammar = str(env, jgrammar), probe = str(env, jprobe);
    l->probe = -1.f;
    const llama_token yes[2] = { first_token(l->vocab, "true"), first_token(l->vocab, " true") };
    const llama_token no[2] = { first_token(l->vocab, "false"), first_token(l->vocab, " false") };

    // the model's own chat template (chatml for Qwen, Gemma's own …)
    const char * tmpl = llama_model_chat_template(l->model, nullptr);
    llama_chat_message msgs[2] = { { "system", sys.c_str() }, { "user", user.c_str() } };
    std::vector<char> buf(2 * (sys.size() + user.size()) + 512);
    int len = llama_chat_apply_template(tmpl, msgs, 2, true, buf.data(), (int32_t) buf.size());
    if (len > (int) buf.size()) { buf.resize(len + 1); len = llama_chat_apply_template(tmpl, msgs, 2, true, buf.data(), (int32_t) buf.size()); }
    if (len < 0) { LOGW("llm: no chat template"); return nullptr; }
    const std::string prompt(buf.data(), len);

    int n_prompt = -llama_tokenize(l->vocab, prompt.c_str(), (int32_t) prompt.size(), nullptr, 0, true, true);
    std::vector<llama_token> toks(n_prompt);
    if (llama_tokenize(l->vocab, prompt.c_str(), (int32_t) prompt.size(), toks.data(), n_prompt, true, true) < 0) return nullptr;
    const int n_ctx = (int) llama_n_ctx(l->ctx);
    if (n_prompt + maxTokens > n_ctx) {
        LOGW("llm: prompt %d + %d tokens over the context %d", n_prompt, (int) maxTokens, n_ctx);
        return nullptr;
    }

    llama_memory_clear(llama_get_memory(l->ctx), true);
    auto sp = llama_sampler_chain_default_params();
    sp.no_perf = true;
    llama_sampler * smpl = llama_sampler_chain_init(sp);
    if (!grammar.empty()) {
        llama_sampler * g = llama_sampler_init_grammar(l->vocab, grammar.c_str(), "root");
        if (!g) { LOGW("llm: grammar not parsed"); llama_sampler_free(smpl); return nullptr; }
        llama_sampler_chain_add(smpl, g);
    }
    llama_sampler_chain_add(smpl, llama_sampler_init_greedy());

    llama_batch_ext * batch = llama_batch_ext_init(l->ctx);
    auto put = [&](const llama_token * t, int n, int pos0) {
        llama_batch_ext_clear(batch);
        for (int i = 0; i < n; i++) {
            const int idx = llama_batch_ext_add_token(batch, 0, t[i]);
            const llama_pos pos = pos0 + i;
            llama_batch_ext_set_pos(batch, idx, &pos);
        }
        llama_batch_ext_set_output_logits(batch, n - 1, true);
    };
    std::string out;
    bool ok = true;
    // the prompt, a batch at a time
    for (int i = 0; i < n_prompt && ok; i += l->n_batch) {
        const int n = std::min(l->n_batch, n_prompt - i);
        put(toks.data() + i, n, i);
        if (llama_process(l->ctx, LLAMA_PROCESS_TYPE_DECODE, batch) != 0) ok = false;
    }
    int pos = n_prompt;
    for (int k = 0; ok && k < maxTokens; k++) {
        if (!probe.empty() && l->probe < 0) {
            size_t e = out.find_last_not_of(" \t\n");
            if (e != std::string::npos && e + 1 >= probe.size() && out.compare(e + 1 - probe.size(), probe.size(), probe) == 0) {
                const float * lg = llama_get_logits_ith(l->ctx, -1);
                float lt = -1e30f, lf = -1e30f;
                for (auto x : yes) if (x >= 0) lt = std::max(lt, lg[x]);
                for (auto x : no) if (x >= 0) lf = std::max(lf, lg[x]);
                l->probe = 1.f / (1.f + std::exp(lf - lt));
            }
        }
        llama_token t = llama_sampler_sample(smpl, l->ctx, -1);
        if (llama_vocab_is_eog(l->vocab, t)) break;
        char piece[256];
        const int np = llama_token_to_piece(l->vocab, t, piece, sizeof(piece), 0, false);
        if (np > 0) out.append(piece, np);
        put(&t, 1, pos++);
        if (llama_process(l->ctx, LLAMA_PROCESS_TYPE_DECODE, batch) != 0) ok = false;
    }
    llama_batch_ext_free(batch);
    llama_sampler_free(smpl);
    if (!ok && out.empty()) return nullptr;
    return bytes(env, out);
}

JNIEXPORT jfloat JNICALL Java_org_uengine_pgptpro_awareness_OnDevice_llmProbe(JNIEnv *, jobject, jlong h) {
    auto * l = reinterpret_cast<Llm *>(h);
    return l ? l->probe : -1.f;
}

JNIEXPORT void JNICALL Java_org_uengine_pgptpro_awareness_OnDevice_llmClose(JNIEnv *, jobject, jlong h) {
    auto * l = reinterpret_cast<Llm *>(h);
    if (!l) return;
    if (l->ctx) llama_free(l->ctx);
    if (l->model) llama_model_free(l->model);
    delete l;
}

}  // extern "C"
