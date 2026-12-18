package org.uengine.pgptpro.awareness

import android.app.ActivityManager
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.util.Log
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * The on-device models (files/awareness/models — app-private). The VAD comes in the APK (0.9 MB, copied out once: whisper.cpp reads a
 * file); Whisper and the light LLM are downloaded once, the first time they are needed — the APK stays small (the two are 0.25–1.7 GB,
 * and which ones depends on the phone's memory: AwarenessRules.pick). A download resumes where it stopped (.part + Range), its SHA-256
 * must be the skill's before it is used, and it goes over an unmetered network only unless the person allowed mobile data.
 */
class ModelStore(context: Context) {
    private val c = context.applicationContext
    private val dir = File(c.filesDir, "awareness/models").apply { mkdirs() }

    fun ramGb(): Double {
        val mi = ActivityManager.MemoryInfo()
        c.getSystemService(ActivityManager::class.java).getMemoryInfo(mi)
        return mi.totalMem / 1_073_741_824.0
    }

    fun file(m: AwarenessRules.Model) = File(dir, m.file)
    /** the room left on the phone's own storage */
    fun freeBytes(): Long = try { android.os.StatFs(dir.path).availableBytes } catch (e: Exception) { Long.MAX_VALUE }
    /** the room a model still needs (what is not downloaded yet) and a margin for the phone */
    fun needs(m: AwarenessRules.Model): Long = Math.max(0L, m.bytes - File(dir, m.file + ".part").length()) + MARGIN
    private fun okMark(m: AwarenessRules.Model) = File(dir, m.file + ".ok")
    /** downloaded and verified (the mark holds the SHA-256 it was checked against) */
    fun ready(m: AwarenessRules.Model?): Boolean =
        m != null && file(m).length() == m.bytes && okMark(m).exists() && okMark(m).readText().trim() == m.sha256

    /** the VAD model out of the APK, once */
    fun vad(rules: AwarenessRules): File? {
        val f = File(dir, rules.vadAsset.substringAfterLast('/'))
        if (f.length() > 0) return f
        return try {
            c.assets.open(rules.vadAsset).use { i -> FileOutputStream(File(dir, f.name + ".tmp")).use { o -> i.copyTo(o) } }
            File(dir, f.name + ".tmp").renameTo(f); f
        } catch (e: Exception) { Log.w(TAG, "vad asset: ${e.message}"); null }
    }

    fun networkAllows(mobileData: Boolean): Boolean {
        val cm = c.getSystemService(ConnectivityManager::class.java)
        val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
        if (!caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) return false
        return mobileData || caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
    }

    /** the models of other sizes (the phone moved to another, a company changed the list): their room back */
    fun keepOnly(keep: Collection<AwarenessRules.Model>) {
        val names = keep.flatMap { listOf(it.file, it.file + ".ok", it.file + ".part") }.toSet() + setOf("ggml-silero-v6.2.0.bin")
        for (f in dir.listFiles() ?: emptyArray()) if (f.name !in names && !f.name.startsWith("ggml-silero")) f.delete()
    }

    /** → true when the model is there and verified; progress(done, total) while it comes; stop() true ends it (kept for later) */
    fun download(m: AwarenessRules.Model, progress: (Long, Long) -> Unit, stop: () -> Boolean): Boolean {
        if (ready(m)) return true
        val part = File(dir, m.file + ".part")
        if (part.length() > m.bytes) part.delete()
        var have = part.length()
        try {
            val conn = (URL(m.url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 15000; readTimeout = 30000; instanceFollowRedirects = true
                if (have > 0) setRequestProperty("Range", "bytes=$have-")
            }
            val code = conn.responseCode
            if (code == 200 && have > 0) { have = 0; part.delete() } // the server ignored Range: from the start
            if (code != 200 && code != 206) { Log.w(TAG, "${m.id}: HTTP $code"); conn.disconnect(); return false }
            conn.inputStream.use { input ->
                FileOutputStream(part, have > 0).use { out ->
                    val buf = ByteArray(1 shl 16)
                    var last = 0L
                    while (true) {
                        if (stop()) { Log.i(TAG, "${m.id}: stopped at $have"); return false }
                        val n = input.read(buf)
                        if (n < 0) break
                        out.write(buf, 0, n); have += n
                        if (have - last > (4 shl 20)) { progress(have, m.bytes); last = have }
                    }
                }
            }
            conn.disconnect()
        } catch (e: Exception) { Log.w(TAG, "${m.id}: ${e.javaClass.simpleName} ${e.message}"); return false }
        progress(have, m.bytes)
        if (part.length() != m.bytes) { Log.w(TAG, "${m.id}: size ${part.length()} ≠ ${m.bytes}"); if (part.length() > m.bytes) part.delete(); return false }
        val sha = sha256(part)
        if (sha != m.sha256) { Log.w(TAG, "${m.id}: sha256 differs — deleted"); part.delete(); return false }
        file(m).delete()
        if (!part.renameTo(file(m))) return false
        okMark(m).writeText(m.sha256)
        return true
    }

    companion object {
        private const val TAG = "pgpt-awareness"
        /** what is left free for the phone after a model (and the most the speech queue may still use) */
        const val MARGIN = 500L shl 20
        fun sha256(f: File): String {
            val md = MessageDigest.getInstance("SHA-256")
            f.inputStream().use { i -> val b = ByteArray(1 shl 16); while (true) { val n = i.read(b); if (n < 0) break; md.update(b, 0, n) } }
            return md.digest().joinToString("") { "%02x".format(it) }
        }
    }
}
