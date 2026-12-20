package org.uengine.pgptpro.awareness

import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** 16 kHz mono 16-bit PCM WAV, the only kind the awareness queue keeps — pure (WavTest). */
object Wav {
    const val RATE = 16000

    fun bytes(pcm: ShortArray, rate: Int = RATE): ByteArray {
        val data = pcm.size * 2
        val b = ByteBuffer.allocate(44 + data).order(ByteOrder.LITTLE_ENDIAN)
        b.put("RIFF".toByteArray()).putInt(36 + data).put("WAVE".toByteArray())
        b.put("fmt ".toByteArray()).putInt(16).putShort(1).putShort(1).putInt(rate).putInt(rate * 2).putShort(2).putShort(16)
        b.put("data".toByteArray()).putInt(data)
        for (s in pcm) b.putShort(s)
        return b.array()
    }

    fun write(f: File, pcm: ShortArray) {
        val tmp = File(f.parentFile, f.name + ".tmp")
        tmp.writeBytes(bytes(pcm))
        if (!tmp.renameTo(f)) { f.delete(); tmp.renameTo(f) }
    }

    /** a 16-bit PCM WAV → its samples (the first channel when it has two), with its rate; null when it is not one */
    fun read(bytes: ByteArray): Pair<ShortArray, Int>? {
        if (bytes.size < 44 || String(bytes, 0, 4) != "RIFF" || String(bytes, 8, 4) != "WAVE") return null
        val b = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        var p = 12
        var channels = 1; var rate = RATE; var bits = 16
        while (p + 8 <= bytes.size) {
            val id = String(bytes, p, 4); val len = b.getInt(p + 4)
            if (len < 0) return null
            if (id == "fmt ") { channels = b.getShort(p + 10).toInt(); rate = b.getInt(p + 12); bits = b.getShort(p + 22).toInt() }
            if (id == "data") {
                if (bits != 16 || channels < 1) return null
                val n = Math.min(len, bytes.size - p - 8) / (2 * channels)
                val out = ShortArray(n) { i -> b.getShort(p + 8 + i * 2 * channels) }
                return out to rate
            }
            p += 8 + len + (len and 1)
        }
        return null
    }

    fun read(f: File): ShortArray? = try { read(f.readBytes())?.takeIf { it.second == RATE }?.first } catch (e: Exception) { null }

    /** the samples as Whisper and the VAD take them: float in -1..1 */
    fun floats(pcm: ShortArray, n: Int = pcm.size): FloatArray = FloatArray(n) { pcm[it] / 32768f }

    /** the loudness of a block (RMS, 0..1) — the cheap gate before the VAD in a quiet room */
    fun rms(pcm: ShortArray, n: Int = pcm.size): Double {
        if (n <= 0) return 0.0
        var s = 0.0
        for (i in 0 until n) { val x = pcm[i] / 32768.0; s += x * x }
        return Math.sqrt(s / n)
    }

    /** a WAV's duration without reading its samples (the queue's size) */
    fun durationMs(f: File): Long = try {
        RandomAccessFile(f, "r").use { Math.max(0L, (it.length() - 44) / 2 * 1000 / RATE) }
    } catch (e: Exception) { 0 }
}
