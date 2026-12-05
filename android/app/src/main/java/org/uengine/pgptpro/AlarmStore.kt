package org.uengine.pgptpro

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * The strong alarms this phone holds, kept across a restart of the app:
 *   active   — alarms not answered yet: ringing now, or resting until `until` (다시 알림 · a ringing nobody answered)
 *   answered — ids answered here (「받음」), so the page asking again does not ring them again
 *   unsent   — answered ids the web app has not reported to the server yet (window.AndroidBridge.takeAcked)
 */
class AlarmStore(context: Context) {
    companion object { const val LOCAL = "local-" }
    private val sp = context.getSharedPreferences("pgpt-alarm", Context.MODE_PRIVATE)

    data class Active(val alarm: Alarm, val until: Long)

    @Synchronized fun active(): List<Active> {
        val arr = try { JSONArray(sp.getString("active", "[]")) } catch (e: Exception) { JSONArray() }
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            Alarm.parse(o.optString("alarm"))?.let { Active(it, o.optLong("until", 0)) }
        }
    }
    @Synchronized private fun saveActive(list: List<Active>) {
        val arr = JSONArray()
        for (a in list) arr.put(JSONObject().put("alarm", a.alarm.toJson()).put("until", a.until))
        sp.edit().putString("active", arr.toString()).apply()
    }
    @Synchronized fun put(alarm: Alarm, until: Long = 0) = saveActive(active().filter { it.alarm.id != alarm.id } + Active(alarm, until))
    @Synchronized fun rest(id: String, until: Long) = saveActive(active().map { if (it.alarm.id == id) it.copy(until = until) else it })
    @Synchronized fun get(id: String) = active().firstOrNull { it.alarm.id == id }
    /** Alarms that ring now (not resting). */
    @Synchronized fun ringingNow(now: Long = System.currentTimeMillis()) = active().filter { it.until <= now }

    private fun list(key: String): List<String> {
        val arr = try { JSONArray(sp.getString(key, "[]")) } catch (e: Exception) { JSONArray() }
        return (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotEmpty() }
    }
    private fun saveList(key: String, ids: List<String>) = sp.edit().putString(key, JSONArray(AlarmPolicy.capped(ids)).toString()).apply()

    @Synchronized fun answered(): Set<String> = list("answered").toSet()
    /** 「받음」: off the active list, remembered as answered, queued for the server. */
    @Synchronized fun answer(id: String) {
        saveActive(active().filter { it.alarm.id != id })
        saveList("answered", list("answered") + id)
        // this phone's own test alarm is not a notice of the server: nothing to report
        if (!id.startsWith(LOCAL)) saveList("unsent", list("unsent") + id)
    }
    /** The answered ids the page has not sent yet — handed over once. */
    @Synchronized fun takeUnsent(): List<String> {
        val ids = list("unsent")
        sp.edit().putString("unsent", "[]").apply()
        return ids
    }

    var snoozeMinutes: Int
        get() = AlarmPolicy.snoozeMinutes(sp.getInt("snooze", AlarmPolicy.DEFAULT_SNOOZE))
        set(v) = sp.edit().putInt("snooze", AlarmPolicy.snoozeMinutes(v)).apply()
}
