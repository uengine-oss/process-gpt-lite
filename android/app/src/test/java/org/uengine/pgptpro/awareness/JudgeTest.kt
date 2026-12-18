package org.uengine.pgptpro.awareness

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/** What the light LLM reads, how its answer is read, and what goes to Lite (AW-J). */
class JudgeTest {
    private val seoul = TimeZone.getTimeZone("Asia/Seoul")
    private val answer = """{"situation":"거래처와 계약 조건 협의","items":[{"kind":"appointment","text":"김 과장과 계약서 검토 회의","when":"내일 오후 세 시"},
        {"kind":"todo","text":"견적서 수정해 보내기","when":"회의 전"}],"summary":"내일 오후 세 시 계약서 검토 회의를 정했고, 그 전에 견적서를 고쳐 보내기로 했다.",
        "keywords":["계약서","견적서"],"urgency":"normal","confidence":0.86,"clue":true}"""

    @Test fun readsTheModelsAnswer() {
        val v = Judge.parse(answer)!!
        assertEquals("거래처와 계약 조건 협의", v.situation)
        assertEquals(listOf("appointment", "todo"), v.items.map { it.kind })
        assertEquals("내일 오후 세 시", v.items[0].`when`)
        assertEquals("normal", v.urgency)
        assertEquals(0.86, v.confidence, 0.0)
        assertTrue(Judge.isClue(v, AwarenessRules()))
    }

    @Test fun anAnswerThatIsNotOneIsNothing() {
        assertNull(Judge.parse(null))
        assertNull(Judge.parse("{\"situation\":\"잘린"))
        assertNull(Judge.parse("죄송하지만"))
        // unknown kinds and urgencies fall back; confidence is held to 0..1
        val v = Judge.parse("""{"situation":"x","items":[{"kind":"party","text":"t","when":""},{"kind":"todo","text":"","when":""}],"summary":"s","keywords":[],"urgency":"panic","confidence":3,"clue":true}""")!!
        assertEquals(listOf("other"), v.items.map { it.kind })
        assertEquals("normal", v.urgency)
        assertEquals(1.0, v.confidence, 0.0)
    }

    @Test fun onlyASureClueWithWordsIsRaised() {
        val v = Judge.parse(answer)!!
        assertFalse(Judge.isClue(v.copy(clue = false), AwarenessRules()))
        assertFalse(Judge.isClue(v.copy(confidence = 0.5), AwarenessRules()))
        assertTrue(Judge.isClue(v.copy(confidence = 0.5), AwarenessRules(minConfidence = 0.4)))
        assertFalse(Judge.isClue(v.copy(summary = "", items = emptyList()), AwarenessRules()))
    }

    @Test fun theModelReadsTheTimeTheLinesAndWhatWasRaised() {
        val at = 1_766_000_000_000L // 2025-12-17 (KST)
        val w = Conversation.Window(listOf(Conversation.Line(at, "내일 세 시에 보죠"), Conversation.Line(at + 60_000, "네")), listOf("이미 올린 것"))
        val t = Judge.userText(w, at + 120_000, seoul)
        assertTrue(t, t.startsWith("지금: 2025-12-18"))
        assertTrue(t.contains("이 대화에서 이미 올린 단서:\n- 이미 올린 것"))
        assertTrue(t.contains("] 내일 세 시에 보죠\n["))
        assertFalse(Judge.userText(w.copy(earlier = emptyList()), at, seoul).contains("이미 올린"))
    }

    @Test fun theClueCarriesTheVerdictNotWhatWasHeard() {
        val v = Judge.parse(answer)!!
        val c = Judge.clueJson(v, 1_766_000_000_000L, JSONObject().put("stt", "whisper-small-q5_1"), id = "c-1")
        assertEquals("c-1", c.getString("id"))
        assertEquals(setOf("id", "at", "situation", "summary", "urgency", "confidence", "items", "keywords", "models"), c.keys().asSequence().toSet())
        assertEquals(2, c.getJSONArray("items").length())
        assertTrue(c.getString("at").matches(Regex("\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d([+-]\\d\\d:\\d\\d|Z)")))
    }

    @Test fun theGrammarHoldsTheShape() {
        for (k in listOf("situation", "summary", "keywords", "urgency", "clue")) assertTrue(k, Judge.GRAMMAR.contains("\\\"$k\\\":"))
        assertTrue(Judge.GRAMMAR.startsWith("root ::="))
        assertTrue(Judge.GRAMMAR.contains("char ::= ") && Judge.ITEMS_GRAMMAR.contains("char ::= "))
        // the decision comes last, after what it is decided on
        assertTrue(Judge.GRAMMAR.lineSequence().first().trimEnd().endsWith("\"\\\"clue\\\":\" ws bool ws \"}\""))
        // the second step: at least one item
        assertTrue(Judge.ITEMS_GRAMMAR.lineSequence().first().contains("\"[\" ws item ("))
    }

    @Test fun theSecondStepReadsTheItems() {
        val v = Judge.parse(answer)!!
        val w = Conversation.Window(listOf(Conversation.Line(1_766_000_000_000L, "내일 세 시에 보죠")), emptyList())
        assertTrue(Judge.itemsText(w, 1_766_000_000_000L, v, seoul).endsWith("찾은 단서의 요약: ${v.summary}\n"))
        val items = Judge.parseItems("""{"items":[{"kind":"todo","text":"견적서 보내기","when":"오늘 저녁 6시"},{"kind":"x","text":"메모","when":""}]}""")
        assertEquals(listOf("todo", "other"), items.map { it.kind })
        assertTrue(Judge.parseItems("잘린 {").isEmpty())
    }

    @Test fun theWeightIsTheModelsOwnProbability() {
        val v = Judge.parse(answer)!!
        assertEquals(0.93, Judge.withProbe(v, 0.93f).confidence, 0.001)
        assertTrue(Judge.withProbe(v, 0.93f).clue)
        val no = Judge.withProbe(v, 0.2f)
        assertFalse(no.clue); assertFalse(Judge.isClue(no, AwarenessRules()))
        // not read: the answer as it is
        assertEquals(v, Judge.withProbe(v, -1f))
    }
}
