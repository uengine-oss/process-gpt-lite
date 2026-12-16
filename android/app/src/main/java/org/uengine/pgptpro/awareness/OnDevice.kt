package org.uengine.pgptpro.awareness

import android.os.Build
import android.util.Log
import java.io.File

/**
 * The on-device models behind JNI (src/main/cpp/ondevice.cpp — whisper.cpp's Silero VAD and Whisper, llama.cpp). The library is built
 * for arm64 with dot-product and half-float instructions (armv8.2-a+dotprod+fp16 — every phone with the memory for this feature has
 * them); supported() reads the CPU before loading it, so an older phone is told 「이 휴대폰에서는 쓸 수 없어요」 instead of crashing.
 */
object OnDevice {
    private const val TAG = "pgpt-awareness"
    private var loaded: Boolean? = null

    /** the CPU features the library needs, from /proc/cpuinfo's 「Features」 (pure — OnDeviceTest) */
    fun cpuOk(cpuinfo: String, abis: List<String>): Boolean {
        if ("arm64-v8a" !in abis) return false
        val features = cpuinfo.lineSequence().filter { it.trim().startsWith("Features") }.flatMap { it.substringAfter(':').trim().split(Regex("\\s+")) }.toSet()
        return "asimddp" in features && ("asimdhp" in features || "fphp" in features)
    }

    @Synchronized fun supported(): Boolean {
        loaded?.let { return it }
        val info = try { File("/proc/cpuinfo").readText() } catch (e: Exception) { "" }
        val ok = cpuOk(info, Build.SUPPORTED_ABIS.toList()) && try { System.loadLibrary("pgpt_ondevice"); true } catch (e: Throwable) {
            Log.w(TAG, "library: ${e.message}"); false
        }
        loaded = ok
        return ok
    }

    external fun vadOpen(path: String, threads: Int): Long
    external fun vadProbs(h: Long, pcm: FloatArray, n: Int): FloatArray?
    external fun vadReset(h: Long)
    external fun vadClose(h: Long)

    external fun sttOpen(path: String): Long
    external fun sttRun(h: Long, pcm: FloatArray, n: Int, lang: String, threads: Int, prompt: String, noSpeechMax: Float): ByteArray?
    external fun sttClose(h: Long)

    external fun llmOpen(path: String, nCtx: Int, threads: Int): Long
    /** probe: a key of the answer (Judge.PROBE) where the model's probability of true over false is kept — llmProbe after the run */
    external fun llmRun(h: Long, system: String, user: String, grammar: String, maxTokens: Int, probe: String): ByteArray?
    external fun llmProbe(h: Long): Float
    external fun llmClose(h: Long)
}
