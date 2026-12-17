package org.uengine.pgptpro.awareness

/**
 * What the always-on listening does right now — pure, unit-tested (AwarenessPolicyTest). Three modes:
 *   LIVE  — listen (VAD), transcribe the waiting speech and judge it now
 *   DEFER — listen and keep the speech segments on the phone; transcribe them later (batch, when charging or cool again)
 *   PAUSE — do not listen at all (a call, the phone is hot, the battery is nearly empty) — listening comes back by itself
 * Battery and heat: the heavy models run on the charger when the person chose so (「충전할 때만」) or when the battery is low or the power
 * saver is on (then the judging is off too); listening stops under the critical battery or when the phone is hot.
 */
object AwarenessPolicy {
    enum class Mode { LIVE, DEFER, PAUSE }
    /** reason: call · mic-busy · hot · battery-critical · warm · battery-low · saver · charge-only · models · "" */
    data class Plan(val mode: Mode, val reason: String, val judge: Boolean, val sttThreads: Int)
    /** level 0..100; thermal — PowerManager.THERMAL_STATUS_* (0 none … 3 severe … 6 shutdown) */
    data class Power(val charging: Boolean, val level: Int, val saver: Boolean, val thermal: Int)

    const val THERMAL_MODERATE = 2
    const val THERMAL_SEVERE = 3

    fun plan(p: Power, rules: AwarenessRules, chargeOnly: Boolean, inCall: Boolean, modelsReady: Boolean, cores: Int): Plan {
        val threads = if (p.charging) (cores - 2).coerceIn(2, 6) else 2
        fun pause(r: String) = Plan(Mode.PAUSE, r, false, threads)
        fun defer(r: String, judge: Boolean = false) = Plan(Mode.DEFER, r, judge, threads)
        return when {
            inCall -> pause("call")
            p.thermal >= THERMAL_SEVERE -> pause("hot")
            !p.charging && p.level in 0..rules.criticalBattery -> pause("battery-critical")
            p.thermal >= THERMAL_MODERATE -> defer("warm")
            !p.charging && p.level in 0..rules.lowBattery -> defer("battery-low")
            !p.charging && p.saver -> defer("saver")
            chargeOnly && !p.charging -> defer("charge-only")
            !modelsReady -> defer("models")
            else -> Plan(Mode.LIVE, "", true, threads)
        }
    }

    /** the speech waiting for the charger: over maxMinutes, the oldest go first → how many of the oldest to drop */
    fun overQueue(durationsMs: List<Long>, maxMinutes: Int): Int {
        var total = durationsMs.sum()
        val cap = maxMinutes * 60_000L
        var drop = 0
        while (total > cap && drop < durationsMs.size) { total -= durationsMs[drop]; drop++ }
        return drop
    }
}
