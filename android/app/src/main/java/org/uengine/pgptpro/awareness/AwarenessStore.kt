package org.uengine.pgptpro.awareness

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * What the always-on listening keeps on this phone (app-private, never sent as it is):
 *   on · consented · chargeOnly · mobileData — the person's choices (설정 › 상시 상황인식)
 *   skill      — the company's awareness-clue skill as the page handed it over (setAwarenessSkill); empty: the bundled one
 *   status     — what the service does now (shown in its notification and the settings)
 *   clues      — the clues judged here: `pending` until the page of their server and person has given them to the server
 *                (POST /api/awareness/clues), then `sent` (ClueBook — whose a clue is)
 *   lines      — the transcribed lines of the last transcriptHours, for the person to see what was heard (settings 「최근 들은 말」)
 *   today      — counts of the day (speech segments, transcribed lines, clues)
 * The clues themselves live on the server (Home cards — the shared store); here only the ones on their way and a short list to show.
 */
class AwarenessStore(context: Context) {
    companion object {
        const val CONSENT_VERSION = 1
        private const val MAX_LINES = 60
    }
    private val c = context.applicationContext
    private val sp = c.getSharedPreferences("pgpt-awareness", Context.MODE_PRIVATE)

    var on: Boolean
        get() = sp.getBoolean("on", false)
        set(v) = sp.edit().putBoolean("on", v).apply()
    var consented: Boolean
        get() = sp.getInt("consent", 0) >= CONSENT_VERSION
        set(v) = sp.edit().putInt("consent", if (v) CONSENT_VERSION else 0).apply()
    /** transcribe only on the charger (받아쓰기는 충전할 때만) */
    var chargeOnly: Boolean
        get() = sp.getBoolean("charge_only", false)
        set(v) = sp.edit().putBoolean("charge_only", v).apply()
    /** the models may come over mobile data too (default: Wi-Fi and other unmetered networks only) */
    var mobileData: Boolean
        get() = sp.getBoolean("mobile_data", false)
        set(v) = sp.edit().putBoolean("mobile_data", v).apply()

    // ---- the skill ----
    /** the company's skill ({version, rules, prompts}) as the page gave it → true when it is new to this phone */
    @Synchronized fun putSkill(json: String?): Boolean {
        val o = try { JSONObject(json ?: return false) } catch (e: Exception) { return false }
        val version = o.optString("version", "").take(40)
        if (version.isEmpty() || o.optJSONObject("rules") == null) return false
        if (version == skillVersion()) return false
        sp.edit().putString("skill", JSONObject().put("version", version).put("rules", o.getJSONObject("rules"))
            .put("judge", o.optJSONObject("prompts")?.optString("judge", "") ?: "")
            .put("items", o.optJSONObject("prompts")?.optString("items", "") ?: "").toString()).apply()
        return true
    }
    fun skillVersion(): String = try { JSONObject(sp.getString("skill", "{}")).optString("version", "") } catch (e: Exception) { "" }

    /** the rules this phone judges with: the bundled skill (assets/awareness/skill) under the company's */
    fun rules(): AwarenessRules {
        val base = try { JSONObject(c.assets.open("awareness/skill/rules.json").bufferedReader().use { it.readText() }) } catch (e: Exception) { JSONObject() }
        fun asset(name: String) = try { c.assets.open("awareness/skill/prompts/$name").bufferedReader().use { it.readText() } } catch (e: Exception) { "" }
        val own = try { JSONObject(sp.getString("skill", "{}")) } catch (e: Exception) { JSONObject() }
        return AwarenessRules.parse(base, asset("judge.md"), own.optJSONObject("rules"), own.optString("judge", ""), own.optString("version", "").ifEmpty { "bundled" },
            asset("items.md"), own.optString("items", ""))
    }

    // ---- status ----
    data class Status(val state: String, val reason: String, val detail: String, val at: Long)
    fun status(state: String, reason: String = "", detail: String = "") =
        sp.edit().putString("status", JSONObject().put("state", state).put("reason", reason).put("detail", detail).put("at", System.currentTimeMillis()).toString()).apply()
    fun status(): Status = try {
        val o = JSONObject(sp.getString("status", "{}"))
        Status(o.optString("state", "off"), o.optString("reason", ""), o.optString("detail", ""), o.optLong("at", 0))
    } catch (e: Exception) { Status("off", "", "", 0) }

    // ---- today's counts ----
    private fun day() = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
    @Synchronized fun count(key: String, by: Int = 1) {
        val o = today()
        o.put(key, o.optInt(key, 0) + by)
        sp.edit().putString("today", o.toString()).apply()
    }
    @Synchronized fun today(): JSONObject {
        val o = try { JSONObject(sp.getString("today", "{}")) } catch (e: Exception) { JSONObject() }
        return if (o.optString("day") == day()) o else JSONObject().put("day", day())
    }

    // ---- clues (whose they are: ClueBook) ----
    @Synchronized private fun clues(): List<JSONObject> = try { JSONArray(sp.getString("clues", "[]")).let { a -> (0 until a.length()).map { a.getJSONObject(it) } } } catch (e: Exception) { emptyList() }
    @Synchronized private fun saveClues(list: List<JSONObject>) =
        sp.edit().putString("clues", JSONArray(ClueBook.prune(list, System.currentTimeMillis())).toString()).apply()
    private fun owners(): JSONObject = try { JSONObject(sp.getString("owners", "{}")) } catch (e: Exception) { JSONObject() }
    /** the person last signed in to this server here (the page tells — pendingFor), empty when nobody yet */
    fun ownerOf(server: String): String = owners().optString(server, "")

    /** a clue judged here, for the server the app is set to and the person last signed in to it */
    @Synchronized fun addClue(clue: JSONObject, server: String) = saveClues(clues() + ClueBook.made(clue, server, ownerOf(server), System.currentTimeMillis()))

    /** the page of `server` with `user` signed in asks → that person's clues waiting, as the server takes them */
    @Synchronized fun pendingFor(server: String, user: String): JSONArray {
        val o = owners()
        val list = ClueBook.claim(clues(), o, server, user)
        sp.edit().putString("owners", o.toString()).apply()
        saveClues(list)
        return ClueBook.pendingFor(list, server, user)
    }
    /** any clue waiting for this phone's current server (the bridge's awarenessSupport — a count only) */
    @Synchronized fun pendingCount(server: String): Int = clues().count { it.optString("state") == "pending" && it.optString("server") == server }

    /** the server took these (its answer's ids) → sent */
    @Synchronized fun sent(ids: Collection<String>, server: String, user: String): Int {
        val (list, n) = ClueBook.sent(clues(), ids, server, user)
        saveClues(list)
        return n
    }
    @Synchronized fun recentClues(n: Int = 5): List<JSONObject> = clues().takeLast(n).reversed()

    // ---- transcribed lines (this phone only) ----
    @Synchronized fun addLine(at: Long, text: String, hours: Int) {
        if (hours <= 0) return
        val cut = System.currentTimeMillis() - hours * 3_600_000L
        val a = lines().filter { it.optLong("at") >= cut }.takeLast(MAX_LINES - 1) + JSONObject().put("at", at).put("text", text.take(500))
        sp.edit().putString("lines", JSONArray(a).toString()).apply()
    }
    @Synchronized fun lines(): List<JSONObject> = try { JSONArray(sp.getString("lines", "[]")).let { a -> (0 until a.length()).map { a.getJSONObject(it) } } } catch (e: Exception) { emptyList() }
    @Synchronized fun pruneLines(hours: Int) {
        val cut = System.currentTimeMillis() - hours * 3_600_000L
        sp.edit().putString("lines", JSONArray(lines().filter { hours > 0 && it.optLong("at") >= cut }).toString()).apply()
    }
    /** 「지우기」: the lines heard, the speech waiting for the charger */
    @Synchronized fun forgetHeard() {
        sp.edit().putString("lines", "[]").apply()
        SpeechQueue(c).clear()
    }

    val dir: File get() = File(c.filesDir, "awareness").apply { mkdirs() }
}
