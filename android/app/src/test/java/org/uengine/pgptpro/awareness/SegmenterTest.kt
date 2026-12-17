package org.uengine.pgptpro.awareness

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Speech segments out of the VAD's probabilities (AW-J). One frame = 512 samples = 32 ms. */
class SegmenterTest {
    private val v = AwarenessRules.Vad(startProb = 0.6, endProb = 0.35, minSpeechMs = 300, silenceMs = 1500, preRollMs = 500,
        maxSegmentSec = 28, minSegmentMs = 600)
    private fun frame(mark: Short) = ShortArray(512) { mark }

    /** feeds `seconds` of frames with probability p (each frame's samples = its index, so where a segment starts can be read) */
    private fun run(s: Segmenter, plan: List<Pair<Double, Float>>, start: Long = 1_000_000L): List<Segmenter.Segment> {
        val out = mutableListOf<Segmenter.Segment>()
        var i = 0
        for ((sec, p) in plan) repeat((sec * 1000 / 32).toInt()) {
            s.push(frame((i % 30000).toShort()), p, start + i * 32L)?.let { out.add(it) }
            i++
        }
        return out
    }

    @Test fun oneUtteranceWithItsFirstHalfSecond() {
        val segs = run(Segmenter(v), listOf(2.0 to 0.05f, 2.0 to 0.9f, 2.0 to 0.05f))
        assertEquals(1, segs.size)
        val s = segs[0]
        // starts about 0.5 s before the speech was sure (pre-roll) — the speech began at 2.0 s
        assertTrue("start ${s.startMs - 1_000_000}", s.startMs - 1_000_000 in 1400L..1700L)
        // 2 s of speech + the pre-roll + a short pad; the 1.5 s of silence that ended it is not kept
        assertTrue("duration ${s.durationMs}", s.durationMs in 2700L..3100L)
    }

    @Test fun aCoughIsNotSpeech() {
        // too short to start (under 300 ms)
        assertEquals(0, run(Segmenter(v), listOf(1.0 to 0.0f, 0.2 to 0.95f, 3.0 to 0.0f)).size)
        // started, but under 600 ms of speech — the pre-roll and the pad do not count
        assertEquals(0, run(Segmenter(v), listOf(1.0 to 0.0f, 0.4 to 0.95f, 3.0 to 0.0f)).size)
        assertEquals(0, run(Segmenter(v.copy(preRollMs = 0)), listOf(1.0 to 0.0f, 0.4 to 0.95f, 3.0 to 0.0f)).size)
        assertEquals(1, run(Segmenter(v), listOf(1.0 to 0.0f, 0.8 to 0.95f, 3.0 to 0.0f)).size)
    }

    @Test fun aShortPauseDoesNotEndIt() {
        val segs = run(Segmenter(v), listOf(1.0 to 0.0f, 2.0 to 0.9f, 1.0 to 0.1f, 2.0 to 0.9f, 2.0 to 0.0f))
        assertEquals(1, segs.size)
        assertTrue(segs[0].durationMs > 5000)
    }

    @Test fun aLongTalkIsCutAtTheLimit() {
        val segs = run(Segmenter(v), listOf(1.0 to 0.0f, 70.0 to 0.9f, 2.0 to 0.0f))
        assertEquals(3, segs.size)
        assertTrue(segs.all { it.durationMs <= 28_100 })
        // the pieces follow one another
        assertTrue(segs[1].startMs > segs[0].startMs + 27_000)
    }

    @Test fun flushEndsTheSpeechGoingOn() {
        val s = Segmenter(v)
        assertEquals(0, run(s, listOf(1.0 to 0.0f, 2.0 to 0.9f)).size)
        assertTrue(s.inSpeech)
        val seg = s.flush()
        assertTrue(seg != null && seg.durationMs >= 2000)
        assertNull(s.flush())
    }
}
