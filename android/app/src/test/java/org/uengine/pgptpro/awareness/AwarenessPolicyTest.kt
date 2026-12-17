package org.uengine.pgptpro.awareness

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.uengine.pgptpro.awareness.AwarenessPolicy.Mode

/** When it listens, transcribes on the spot, waits for the charger or rests (AW-J). */
class AwarenessPolicyTest {
    private val rules = AwarenessRules(lowBattery = 20, criticalBattery = 10)
    private fun plan(charging: Boolean = false, level: Int = 80, saver: Boolean = false, thermal: Int = 0, chargeOnly: Boolean = false,
                     inCall: Boolean = false, ready: Boolean = true) =
        AwarenessPolicy.plan(AwarenessPolicy.Power(charging, level, saver, thermal), rules, chargeOnly, inCall, ready, 8)

    @Test fun listensAndTranscribesOnTheSpot() {
        val p = plan()
        assertEquals(Mode.LIVE, p.mode); assertTrue(p.judge); assertEquals(2, p.sttThreads)
        assertEquals(6, plan(charging = true).sttThreads) // more threads on the charger
    }

    @Test fun aCallPausesAndItComesBackAfter() {
        assertEquals(Mode.PAUSE to "call", plan(inCall = true).let { it.mode to it.reason })
        assertEquals(Mode.LIVE, plan(inCall = false).mode)
    }

    @Test fun heatAndAnEmptyBattery() {
        assertEquals(Mode.PAUSE to "hot", plan(thermal = AwarenessPolicy.THERMAL_SEVERE).let { it.mode to it.reason })
        assertEquals(Mode.DEFER to "warm", plan(thermal = AwarenessPolicy.THERMAL_MODERATE).let { it.mode to it.reason })
        assertEquals(Mode.PAUSE to "battery-critical", plan(level = 8).let { it.mode to it.reason })
        // on the charger an empty battery is no reason to stop
        assertEquals(Mode.LIVE, plan(level = 8, charging = true).mode)
    }

    @Test fun aLowBatteryKeepsTheSpeechForTheCharger() {
        val p = plan(level = 18)
        assertEquals(Mode.DEFER to "battery-low", p.mode to p.reason)
        assertFalse(p.judge)
        assertEquals(Mode.DEFER to "saver", plan(saver = true).let { it.mode to it.reason })
        assertEquals(Mode.LIVE, plan(level = 18, charging = true).mode)
    }

    @Test fun onlyOnTheChargerWhenThePersonChoseSo() {
        assertEquals(Mode.DEFER to "charge-only", plan(chargeOnly = true).let { it.mode to it.reason })
        assertEquals(Mode.LIVE, plan(chargeOnly = true, charging = true).mode)
    }

    @Test fun withoutTheModelsTheSpeechWaits() {
        assertEquals(Mode.DEFER to "models", plan(ready = false).let { it.mode to it.reason })
    }

    @Test fun theQueueDropsItsOldestOverTheLimit() {
        val min = 60_000L
        assertEquals(0, AwarenessPolicy.overQueue(listOf(10 * min, 10 * min), 30))
        assertEquals(2, AwarenessPolicy.overQueue(listOf(10 * min, 10 * min, 10 * min, 10 * min), 25))
        assertEquals(0, AwarenessPolicy.overQueue(emptyList(), 1))
    }
}
