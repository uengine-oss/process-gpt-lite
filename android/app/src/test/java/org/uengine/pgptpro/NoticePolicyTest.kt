package org.uengine.pgptpro

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * 알림 급함 등급 on this phone (change notification-urgency-levels): 아주 긴급 rings until 「받음」 (or only notifies during 방해 금지 when the
 * person chose so), 보통 notifies (with or without its sound; nothing while the app is in front — Home shows it), 참고 stays on Home's list
 * (or a quiet notification when the person chose so).
 */
class NoticePolicyTest {
    private val defaults = NoticePolicy.Settings()

    @Test fun urgentRingsUntilAnsweredAndDoNotDisturbIsThePersonsChoice() {
        assertEquals("alarm", NoticePolicy.decide("urgent", defaults, dnd = false, front = false))
        assertEquals("alarm", NoticePolicy.decide("urgent", defaults, dnd = false, front = true))
        assertEquals("alarm", NoticePolicy.decide("urgent", defaults, dnd = true, front = false))
        assertEquals("loud", NoticePolicy.decide("urgent", defaults.copy(urgentThroughDnd = false), dnd = true, front = false))
        assertEquals("alarm", NoticePolicy.decide("urgent", defaults.copy(urgentThroughDnd = false), dnd = false, front = false))
        // the older name
        assertEquals("alarm", NoticePolicy.decide("strong", defaults, dnd = false, front = false))
    }

    @Test fun normalNotifiesOnlyWhenTheAppIsNotInFront() {
        assertEquals("loud", NoticePolicy.decide("normal", defaults, dnd = false, front = false))
        assertEquals("none", NoticePolicy.decide("normal", defaults, dnd = false, front = true))
        assertEquals("quiet", NoticePolicy.decide("normal", defaults.copy(normalSound = false), dnd = false, front = false))
        // an unknown level is normal
        assertEquals("loud", NoticePolicy.decide("whatever", defaults, dnd = false, front = false))
        assertEquals("loud", NoticePolicy.decide("", defaults, dnd = false, front = false))
    }

    @Test fun infoStaysOnTheListUnlessThePersonWantsAQuietNotification() {
        assertEquals("none", NoticePolicy.decide("info", defaults, dnd = false, front = false))
        assertEquals("quiet", NoticePolicy.decide("info", defaults.copy(infoQuiet = true), dnd = false, front = false))
        assertEquals("none", NoticePolicy.decide("info", defaults.copy(infoQuiet = true), dnd = false, front = true))
    }

    @Test fun theBridgesNoticeIsReadSafely() {
        val n = Notice.parse("""{"id":"n-1","title":"  재고   부족 ","text":"A","url":"/routines/1","level":"info"}""")!!
        assertEquals("info", n.level)
        assertEquals("재고 부족", n.title)
        assertEquals("/routines/1", n.url)
        assertEquals("", Notice.parse("""{"id":"n-2","url":"https://elsewhere.example"}""")!!.url)
        assertEquals("normal", Notice.parse("""{"id":"n-3"}""")!!.level)
        assertEquals("urgent", Notice.parse("""{"id":"n-4","level":"strong"}""")!!.level)
        assertNull(Notice.parse("""{"id":"bad id!"}"""))
        assertNull(Notice.parse("not json"))
    }

    @Test fun anUrgentNoticeRingsAsTheStrongAlarm() {
        // what the page hands to raiseAlarm with the level's new name
        assertNotNull(Alarm.parse("""{"id":"n-9","title":"서버 장애","level":"urgent"}"""))
        assertNotNull(Alarm.parse("""{"id":"n-9","title":"서버 장애","level":"strong"}"""))
        assertNull(Alarm.parse("""{"id":"n-9","title":"서버 장애","level":"normal"}"""))
    }
    @Test fun notifyNoticeTakesOnlyNormalAndInfo() {
        // an urgent notice is raiseAlarm's: notifyNotice says "bad" and posts nothing (no second notification beside the alarm or the clue's)
        assertEquals("bad", NoticePolicy.decideNotice("urgent", defaults, front = false))
        assertEquals("bad", NoticePolicy.decideNotice("strong", defaults, front = false))
        assertEquals("loud", NoticePolicy.decideNotice("normal", defaults, front = false))
        assertEquals("none", NoticePolicy.decideNotice("normal", defaults, front = true))
        assertEquals("none", NoticePolicy.decideNotice("info", defaults, front = false))
        assertEquals("quiet", NoticePolicy.decideNotice("info", defaults.copy(infoQuiet = true), front = false))
    }

    @Test fun anUrgentClueRingsOnlyWhenThePersonTurnedItOn() {
        // the model, not the person, chose the clue's urgency: off by default (its heads-up notification comes either way)
        assertEquals("none", NoticePolicy.decideClue(defaults, dnd = false))
        assertEquals("alarm", NoticePolicy.decideClue(defaults.copy(clueRings = true), dnd = false))
        assertEquals("alarm", NoticePolicy.decideClue(defaults.copy(clueRings = true), dnd = true))
        assertEquals("none", NoticePolicy.decideClue(defaults.copy(clueRings = true, urgentThroughDnd = false), dnd = true))
    }
}
