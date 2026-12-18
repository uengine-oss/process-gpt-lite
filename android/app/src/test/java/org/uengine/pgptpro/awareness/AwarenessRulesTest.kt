package org.uengine.pgptpro.awareness

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** The skill awareness-clue as the app reads it: the repository's copy (the APK's), a company's on top, the model list (AW-J). */
class AwarenessRulesTest {
    private val skill = File("../../skills/awareness-clue")
    private val base = JSONObject(File(skill, "rules.json").readText())
    private val prompt = File(skill, "prompts/judge.md").readText()
    private val items = File(skill, "prompts/items.md").readText()

    @Test fun readsTheBundledSkill() {
        val r = AwarenessRules.parse(base, prompt, itemsPrompt = items)
        assertEquals(0.7, r.minConfidence, 0.0)
        assertTrue(r.itemsPrompt.contains("appointment"))
        assertEquals("high", r.notifyUrgency)
        assertEquals(1500, r.vad.silenceMs)
        assertEquals("awareness/ggml-silero-v6.2.0.bin", r.vadAsset)
        assertEquals(3, r.stt.size)
        assertEquals(2, r.llm.size)
        assertTrue(r.judgePrompt.contains("단서"))
        // every model the app may download: https, a SHA-256, a size — and its file name
        for (m in r.stt + r.llm) { assertTrue(m.url.startsWith("https://")); assertEquals(64, m.sha256.length); assertTrue(m.bytes > 0) }
        assertEquals("qwen3-4b-instruct-2507-q4_k_m.gguf", r.llm[0].file)
        assertEquals("whisper-small-q5_1.bin", r.stt[1].file)
    }

    @Test fun picksTheModelsByThePhonesMemory() {
        val r = AwarenessRules.parse(base, prompt)
        assertEquals("whisper-large-v3-turbo-q5_0", r.pick(r.stt, 11.4)!!.id)
        assertEquals("whisper-small-q5_1", r.pick(r.stt, 7.5)!!.id)
        assertEquals("whisper-base-q5_1", r.pick(r.stt, 2.9)!!.id)
        assertEquals("qwen3-4b-instruct-2507-q4_k_m", r.pick(r.llm, 7.5)!!.id)
        assertEquals("qwen3-1.7b-q4_k_m", r.pick(r.llm, 5.5)!!.id)
    }

    @Test fun aCompanysCopyWinsKeyByKey() {
        val own = JSONObject("""{"minConfidence":0.8,"notifyUrgency":"off","vad":{"silenceMs":2000},"language":"KO",
            "models":{"llm":[{"id":"own-llm","url":"https://models.acme.example/own.gguf","sha256":"${"a".repeat(64)}","bytes":10,"minRamGb":0}]}}""")
        val r = AwarenessRules.parse(base, prompt, own, "회사 기준", version = "abc123")
        assertEquals(0.8, r.minConfidence, 0.0)
        assertFalse(r.notifies("high"))
        assertEquals(2000, r.vad.silenceMs)
        assertEquals(0.6, r.vad.startProb, 0.0) // the rest of vad: the bundled
        assertEquals("ko", r.language)
        assertEquals(listOf("own-llm"), r.llm.map { it.id })
        assertEquals(3, r.stt.size)
        assertEquals("회사 기준", r.judgePrompt)
        assertEquals("abc123", r.version)
    }

    @Test fun aModelWithoutHttpsOrHashIsNotDownloaded() {
        val own = JSONObject("""{"models":{"stt":[
            {"id":"plain","url":"http://x.example/a.bin","sha256":"${"b".repeat(64)}","bytes":1},
            {"id":"nohash","url":"https://x.example/a.bin","sha256":"","bytes":1},
            {"id":"../evil","url":"https://x.example/a.bin","sha256":"${"c".repeat(64)}","bytes":1},
            {"id":"ok","url":"https://x.example/a.bin","sha256":"${"d".repeat(64)}","bytes":1}]}}""")
        assertEquals(listOf("ok"), AwarenessRules.parse(base, prompt, own).stt.map { it.id })
    }

    @Test fun outOfRangeValuesAreHeld() {
        val r = AwarenessRules.parse(base, prompt, JSONObject("""{"minConfidence":7,"contextChars":5,"notifyUrgency":"loud","vad":{"maxSegmentSec":90}}"""))
        assertEquals(1.0, r.minConfidence, 0.0)
        assertEquals(200, r.contextChars)
        assertEquals("high", r.notifyUrgency)
        assertEquals(29, r.vad.maxSegmentSec)
        assertTrue(r.notifies("high")); assertFalse(r.notifies("normal"))
        assertTrue(AwarenessRules.parse(base, prompt, JSONObject("""{"notifyUrgency":"normal"}""")).notifies("normal"))
    }
}
