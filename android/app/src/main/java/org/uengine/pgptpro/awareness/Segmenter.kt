package org.uengine.pgptpro.awareness

/**
 * Speech segments out of the VAD's probabilities (one per 512-sample frame, 32 ms at 16 kHz) — pure, unit-tested (SegmenterTest).
 * Speech starts when the probability holds at startProb for minSpeechMs (the preRollMs before it is taken along, so the first syllable is
 * not cut); it ends when it stays under endProb for silenceMs (the silence kept at the end is trimmed to a short pad). A segment longer
 * than maxSegmentSec is cut there and goes on as a new one (Whisper reads at most 30 seconds at a time); one whose speech (from the start
 * of the run that started it to the silence that ended it — not the pre-roll, not the pad) is shorter than minSegmentMs is dropped (a
 * cough, a door).
 */
class Segmenter(private val v: AwarenessRules.Vad, private val rate: Int = 16000, private val frame: Int = FRAME) {
    companion object {
        const val FRAME = 512
        private const val END_PAD_MS = 300
    }
    data class Segment(val startMs: Long, val pcm: ShortArray) {
        val durationMs get() = pcm.size * 1000L / 16000
    }

    private val frameMs = frame * 1000.0 / rate
    private fun frames(ms: Int) = Math.max(1, Math.round(ms / frameMs).toInt())
    private val startFrames = frames(v.minSpeechMs)
    private val silenceFrames = frames(v.silenceMs)
    private val preFrames = if (v.preRollMs <= 0) 0 else frames(v.preRollMs)
    private val maxFrames = frames(v.maxSegmentSec * 1000)
    private val minFrames = frames(v.minSegmentMs)
    private val padFrames = frames(END_PAD_MS)

    // idle: the last frames (pre-roll + the run that may start speech), with their start times
    private val recent = ArrayDeque<Pair<Long, ShortArray>>()
    private var run = 0
    // speaking
    private var speaking = false
    private val seg = ArrayList<ShortArray>()
    private var segStart = 0L
    private var silent = 0
    private var spoken = 0 // frames since the run that started the speech (no pre-roll)

    val inSpeech get() = speaking

    /** one frame (512 samples) with its speech probability; frameStartMs — the wall clock of its first sample → a finished segment, or null */
    fun push(pcm: ShortArray, prob: Float, frameStartMs: Long): Segment? {
        if (!speaking) {
            recent.addLast(frameStartMs to pcm.copyOf())
            while (recent.size > preFrames + startFrames) recent.removeFirst()
            run = if (prob >= v.startProb) run + 1 else 0
            if (run >= startFrames) {
                speaking = true
                seg.clear()
                segStart = recent.first().first
                for ((_, f) in recent) seg.add(f)
                spoken = run
                recent.clear(); run = 0; silent = 0
            }
            return null
        }
        seg.add(pcm.copyOf())
        spoken++
        silent = if (prob < v.endProb) silent + 1 else 0
        if (silent >= silenceFrames) return end(trimTail = true)
        if (seg.size >= maxFrames) {
            // cut here and go on speaking: the next segment starts at the next frame
            val out = emit(seg.size, spoken)
            segStart = frameStartMs + frameMs.toLong()
            seg.clear(); silent = 0; spoken = 0
            return out
        }
        return null
    }

    /** the speech going on now, ended (listening pauses, a call comes, the service stops) → it, or null */
    fun flush(): Segment? = if (speaking) end(trimTail = true) else { recent.clear(); run = 0; null }

    private fun end(trimTail: Boolean): Segment? {
        val keep = if (trimTail) Math.max(0, seg.size - Math.max(0, silent - padFrames)) else seg.size
        val out = emit(keep, spoken - silent)
        speaking = false; seg.clear(); silent = 0; run = 0; spoken = 0; recent.clear()
        return out
    }

    private fun emit(n: Int, voiced: Int): Segment? {
        if (voiced < minFrames || n <= 0) return null
        val pcm = ShortArray(n * frame)
        for (i in 0 until n) System.arraycopy(seg[i], 0, pcm, i * frame, Math.min(frame, seg[i].size))
        return Segment(segStart, pcm)
    }
}
