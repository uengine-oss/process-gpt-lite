package org.uengine.pgptpro

import org.json.JSONObject

/**
 * A strong alarm (강력 알람): what the web app hands over (window.AndroidBridge.raiseAlarm — src/androidAlarm.js), one
 * `alarm_strong` notice of the server (server/lib/alarms.js). The app rings until the person presses 「받음」.
 */
data class Alarm(val id: String, val title: String, val text: String, val url: String, val level: String) {
    fun toJson(): String = JSONObject().put("id", id).put("title", title).put("text", text).put("url", url).put("level", level).toString()

    companion object {
        const val STRONG = "strong"
        private val ID = Regex("^[A-Za-z0-9_.:-]{1,80}$")

        /** The bridge's JSON → an Alarm, or null when it is not one this app rings for (no id, an id that is not an id, not strong). */
        fun parse(json: String?): Alarm? {
            val o = try { JSONObject(json ?: return null) } catch (e: Exception) { return null }
            val id = o.optString("id", "").trim()
            if (!ID.matches(id)) return null
            val level = o.optString("level", STRONG).ifEmpty { STRONG }
            // 아주 긴급 (urgent — change notification-urgency-levels) is the strong alarm's level name now; the older 'strong' stays
            if (level != STRONG && level != "urgent") return null
            // what is shown on the lock screen: plain text, short
            fun clip(s: String, n: Int) = s.replace(Regex("\\s+"), " ").trim().take(n)
            val url = o.optString("url", "").trim()
            return Alarm(id, clip(o.optString("title", ""), 120), clip(o.optString("text", ""), 400),
                // only a path inside the web app (a notice's own link): never another site from the lock screen
                if (url.startsWith("/") && !url.startsWith("//")) url.take(300) else "", STRONG)
        }
    }
}

/**
 * When it rings, for how long, and when again — pure, unit-tested (AlarmPolicyTest).
 * 「받을 때까지」: it rings until 「받음」. So that a phone left on a desk does not ring for hours on end, a ringing that nobody
 * answers for [ringMinutes] rests for the snooze time and then rings again — over and over, until someone answers.
 */
object AlarmPolicy {
    val SNOOZE_CHOICES = listOf(3, 5, 10)
    const val DEFAULT_SNOOZE = 5
    const val RING_MINUTES = 10
    const val RING_MS = RING_MINUTES * 60_000L
    /** Vibration: long buzz, short pause — repeated from index 0. */
    val VIBRATION = longArrayOf(0, 900, 500, 900, 500)

    fun snoozeMinutes(chosen: Int) = if (chosen in SNOOZE_CHOICES) chosen else DEFAULT_SNOOZE
    fun snoozeAt(nowMs: Long, minutes: Int) = nowMs + snoozeMinutes(minutes) * 60_000L
    /** When a ringing nobody answered goes quiet (then rings again after the snooze time). */
    fun restAt(startedMs: Long, ringMinutes: Int = RING_MINUTES) = startedMs + ringMinutes.coerceIn(1, 60) * 60_000L

    /**
     * raiseAlarm from the page for an id: ring it, or not.
     * answered — ids answered here (「받음」) the server may not know of yet; ringing — ids ringing or waiting to ring again.
     */
    fun decide(id: String, answered: Set<String>, ringing: Set<String>): String = when (id) {
        in answered -> "answered"
        in ringing -> "ringing"
        else -> "ring"
    }

    /** The newest [max] ids, the order kept (a small memory of what was answered). */
    fun capped(ids: List<String>, max: Int = 200): List<String> = ids.distinct().takeLast(max)
}
