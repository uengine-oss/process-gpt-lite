package org.uengine.pgptpro.awareness

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Which lines are judged together, and when (AW-J). */
class ConversationTest {
    private val min = 60_000L

    @Test fun aQuietConversationIsJudgedOnce() {
        val c = Conversation(gapMs = 90_000, judgeEveryChars = 240, contextChars = 1200)
        assertTrue(c.add(Conversation.Line(0, "내일 세 시에 보죠")).isEmpty())
        assertTrue(c.add(Conversation.Line(20_000, "네, 사무실에서요")).isEmpty())
        assertNull(c.due(60_000)) // not quiet long enough
        val w = c.due(20_000 + 90_000)!!
        assertEquals(listOf("내일 세 시에 보죠", "네, 사무실에서요"), w.lines.map { it.text })
        assertNull(c.due(20_000 + 200_000)) // judged: not again
    }

    @Test fun aLongGapStartsAnotherConversation() {
        val c = Conversation(90_000, 240, 1200)
        c.add(Conversation.Line(0, "견적서는 금요일까지"))
        val out = c.add(Conversation.Line(10 * min, "점심 뭐 먹지"))
        assertEquals(1, out.size)
        assertEquals(listOf("견적서는 금요일까지"), out[0].lines.map { it.text })
        assertEquals(listOf("점심 뭐 먹지"), c.due(20 * min)!!.lines.map { it.text })
    }

    @Test fun aLongMeetingIsJudgedAsItGrows() {
        val c = Conversation(90_000, judgeEveryChars = 40, contextChars = 60)
        assertTrue(c.add(Conversation.Line(0, "가".repeat(30))).isEmpty())
        val w = c.add(Conversation.Line(5_000, "나".repeat(30)))
        assertEquals(1, w.size)
        // the newest 60 characters at most
        assertEquals(60, w[0].lines.sumOf { it.text.length })
        assertTrue(c.add(Conversation.Line(9_000, "다".repeat(10))).isEmpty())
    }

    @Test fun theCluesAlreadyRaisedGoAlong() {
        val c = Conversation(90_000, 10, 1200)
        c.add(Conversation.Line(0, "금요일까지 견적서 보내기"))
        c.raisedClue("견적서를 금요일까지 보내기로 함")
        val w = c.add(Conversation.Line(1_000, "네 금요일까지 꼭 보낼게요"))
        assertEquals(listOf("견적서를 금요일까지 보내기로 함"), w[0].earlier)
        // a new conversation forgets them
        val next = c.add(Conversation.Line(30 * min, "다른 이야기입니다 오늘 날씨"))
        assertEquals(listOf("다른 이야기입니다 오늘 날씨"), next.last().lines.map { it.text })
        assertTrue(next.last().earlier.isEmpty())
    }

    @Test fun emptyLinesAreNothing() {
        val c = Conversation(90_000, 10, 1200)
        assertTrue(c.add(Conversation.Line(0, "   ")).isEmpty())
        assertEquals(0, c.size)
        assertNull(c.due(10 * min))
    }
}
