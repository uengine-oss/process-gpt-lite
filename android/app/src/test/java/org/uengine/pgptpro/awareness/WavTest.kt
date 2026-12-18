package org.uengine.pgptpro.awareness

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The queue's WAV files and the loudness gate; the CPU check before the on-device library (AW-J). */
class WavTest {
    @Test fun aSegmentComesBackAsItWent() {
        val pcm = ShortArray(16000) { ((it % 200) * 100 - 10000).toShort() }
        val (back, rate) = Wav.read(Wav.bytes(pcm))!!
        assertEquals(16000, rate)
        assertArrayEquals(pcm, back)
        assertNull(Wav.read(ByteArray(10)))
        assertNull(Wav.read("RIFF....WAVEjunk".toByteArray() + ByteArray(40)))
    }

    @Test fun loudness() {
        assertEquals(0.0, Wav.rms(ShortArray(512)), 0.0)
        assertTrue(Wav.rms(ShortArray(512) { 8000 }) > 0.2)
        assertEquals(0.5f, Wav.floats(shortArrayOf(16384))[0], 0.0001f)
    }

    @Test fun theLibraryNeedsDotProductAndHalfFloats() {
        val flagship = "processor\t: 0\nFeatures\t: fp asimd evtstrm aes pmull sha1 sha2 crc32 atomics fphp asimdhp cpuid asimdrdm lrcpc dcpop asimddp\n"
        val old = "processor\t: 0\nFeatures\t: fp asimd evtstrm aes pmull sha1 sha2 crc32 cpuid\n"
        assertTrue(OnDevice.cpuOk(flagship, listOf("arm64-v8a", "armeabi-v7a")))
        assertTrue(!OnDevice.cpuOk(old, listOf("arm64-v8a")))
        assertTrue(!OnDevice.cpuOk(flagship, listOf("x86_64")))
    }
}
