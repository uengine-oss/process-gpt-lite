package org.uengine.pgptpro.awareness

import android.content.Context
import java.io.File

/**
 * Speech segments waiting to be transcribed, on this phone only (files/awareness/queue/<spoken-at>.wav — app-private). Every segment
 * passes through here, live or not: live, the worker takes it at once; deferred (「충전할 때만」, a low battery, a warm phone), it waits
 * for the charger. A segment is deleted as soon as it is transcribed. Over queue.maxMinutes the oldest are dropped; with under 100 MB free on
 * the phone a new segment is not kept.
 */
class SpeechQueue(context: Context) {
    companion object { const val MIN_FREE = 100L shl 20 }
    private val dir = File(context.applicationContext.filesDir, "awareness/queue").apply { mkdirs() }

    private fun files() = (dir.listFiles { f -> f.name.endsWith(".wav") } ?: emptyArray()).sortedBy { it.name }

    /** → how many of the oldest were dropped for room; -1 when the phone has no room for it (it is not kept) */
    @Synchronized fun put(seg: Segmenter.Segment, maxMinutes: Int): Int {
        val free = try { android.os.StatFs(dir.path).availableBytes } catch (e: Exception) { Long.MAX_VALUE }
        if (free < MIN_FREE + seg.pcm.size * 2L) return -1
        var name = "${seg.startMs}.wav"
        var i = 1
        while (File(dir, name).exists()) name = "${seg.startMs}-${i++}.wav"
        Wav.write(File(dir, name), seg.pcm)
        val all = files()
        val drop = AwarenessPolicy.overQueue(all.map { Wav.durationMs(it) }, maxMinutes)
        for (f in all.take(drop)) f.delete()
        return drop
    }

    /** the oldest waiting segment and when it was spoken */
    @Synchronized fun next(): Pair<File, Long>? = files().firstOrNull()?.let { it to (it.name.substringBefore('.').substringBefore('-').toLongOrNull() ?: it.lastModified()) }
    @Synchronized fun done(f: File) { f.delete() }
    @Synchronized fun size() = files().size
    @Synchronized fun minutes() = files().sumOf { Wav.durationMs(it) } / 60_000.0
    @Synchronized fun clear() { for (f in files()) f.delete() }
}
