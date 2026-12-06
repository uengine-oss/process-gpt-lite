package org.uengine.pgptpro

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AlarmPolicyTest {
    @Test fun parsesTheNoticeThePageHandsOver() {
        val a = Alarm.parse("""{"id":"3f1c-9","title":"  삼성전자 급락\n감시 ","text":"5.2% 떨어졌어요","url":"/chat/c/abc","level":"strong"}""")!!
        assertEquals("3f1c-9", a.id)
        assertEquals("삼성전자 급락 감시", a.title)
        assertEquals("/chat/c/abc", a.url)
        assertEquals(a, Alarm.parse(a.toJson()))
    }

    @Test fun ringsOnlyForAStrongAlarmWithAnId() {
        assertNull(Alarm.parse("""{"title":"no id"}"""))
        assertNull(Alarm.parse("""{"id":"a b","title":"not an id"}"""))
        assertNull(Alarm.parse("""{"id":"x1","level":"normal"}"""))
        assertNull(Alarm.parse("not json"))
        assertNull(Alarm.parse(null))
        // level left out: what the bridge is handed is a strong alarm
        assertEquals("strong", Alarm.parse("""{"id":"x1"}""")!!.level)
    }

    @Test fun neverOpensAnotherSiteFromTheLockScreen() {
        assertEquals("", Alarm.parse("""{"id":"x1","url":"https://evil.example/"}""")!!.url)
        assertEquals("", Alarm.parse("""{"id":"x1","url":"//evil.example/"}""")!!.url)
        assertEquals("/settings/schedules?open=1", Alarm.parse("""{"id":"x1","url":"/settings/schedules?open=1"}""")!!.url)
    }

    @Test fun ringsUntilAnsweredAndNotTwice() {
        assertEquals("ring", AlarmPolicy.decide("a", setOf("b"), setOf("c")))
        assertEquals("answered", AlarmPolicy.decide("b", setOf("b"), emptySet()))
        assertEquals("ringing", AlarmPolicy.decide("c", emptySet(), setOf("c")))
    }

    @Test fun snoozeAndRest() {
        assertEquals(5, AlarmPolicy.snoozeMinutes(7))
        assertEquals(3, AlarmPolicy.snoozeMinutes(3))
        assertEquals(1_000L + 10 * 60_000L, AlarmPolicy.snoozeAt(1_000L, 10))
        // a ringing nobody answers rests after RING_MINUTES (then rings again after the snooze time)
        assertEquals(10 * 60_000L, AlarmPolicy.restAt(0))
        assertEquals(60 * 60_000L, AlarmPolicy.restAt(0, 600))
        assertEquals(listOf("b", "c"), AlarmPolicy.capped(listOf("a", "b", "a", "c"), 2))
    }
}
