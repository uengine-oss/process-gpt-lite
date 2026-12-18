package org.uengine.pgptpro.awareness

import org.json.JSONArray
import org.json.JSONObject

/**
 * The skill awareness-clue (skills/awareness-clue: rules.json + prompts/judge.md · items.md) as the app reads it — the copy bundled in the APK
 * (assets/awareness/skill, copied from the repository at build time) or the company's own, handed over by the page
 * (window.AndroidBridge.setAwarenessSkill ← GET /api/awareness/skill). What a company's copy leaves out is the bundled value; what
 * neither has is the default here. Pure (org.json only) — AwarenessRulesTest.
 */
data class AwarenessRules(
    val minConfidence: Double = 0.6,
    /** high · normal · off — the urgency from which the phone notifies at once */
    val notifyUrgency: String = "high",
    val contextChars: Int = 1200,
    val judgeEveryChars: Int = 240,
    val conversationGapSec: Int = 90,
    val maxTokens: Int = 200,
    val itemsMaxTokens: Int = 240,
    /** ko · en · auto · "" (the phone's language) */
    val language: String = "",
    val sttWords: String = "",
    val noSpeechMax: Double = 0.6,
    val vad: Vad = Vad(),
    val lowBattery: Int = 20,
    val criticalBattery: Int = 10,
    val queueMaxMinutes: Int = 180,
    val transcriptHours: Int = 24,
    val vadAsset: String = "awareness/ggml-silero-v6.2.0.bin",
    val stt: List<Model> = emptyList(),
    val llm: List<Model> = emptyList(),
    val judgePrompt: String = "",
    /** the second step, only for a clue: what to look after in it, item by item (prompts/items.md) */
    val itemsPrompt: String = "",
    val version: String = "bundled",
) {
    data class Vad(
        val startProb: Double = 0.6, val endProb: Double = 0.35, val minSpeechMs: Int = 300, val silenceMs: Int = 1500,
        val preRollMs: Int = 500, val maxSegmentSec: Int = 28, val minSegmentMs: Int = 600, val energyFloor: Double = 0.003,
    )
    data class Model(val id: String, val url: String, val sha256: String, val bytes: Long, val minRamGb: Double, val ctx: Int = 2048) {
        val file get() = "$id${if (url.endsWith(".gguf")) ".gguf" else ".bin"}"
    }

    /** the model of a list this phone runs: the first whose minRamGb is at most its memory (the lists go largest first) */
    fun pick(list: List<Model>, ramGb: Double): Model? = list.firstOrNull { it.minRamGb <= ramGb } ?: list.lastOrNull()

    /** an urgency the phone notifies at once */
    fun notifies(urgency: String): Boolean = when (notifyUrgency) {
        "off" -> false
        "normal" -> urgency == "high" || urgency == "normal"
        else -> urgency == "high"
    }

    companion object {
        /** rules.json (+ the judge prompt) → rules; `over` (a company's) wins key by key over `base` (the bundled) */
        fun parse(base: JSONObject, prompt: String, over: JSONObject? = null, overPrompt: String? = null, version: String = "bundled",
                  itemsPrompt: String = "", overItems: String? = null): AwarenessRules {
            val r = merge(base, over ?: JSONObject())
            val v = r.optJSONObject("vad") ?: JSONObject()
            val p = r.optJSONObject("power") ?: JSONObject()
            val m = r.optJSONObject("models") ?: JSONObject()
            val d = AwarenessRules()
            val dv = Vad()
            fun num(o: JSONObject, k: String, def: Double, lo: Double, hi: Double) = o.optDouble(k, def).let { if (it.isNaN()) def else it.coerceIn(lo, hi) }
            fun int(o: JSONObject, k: String, def: Int, lo: Int, hi: Int) = o.optInt(k, def).coerceIn(lo, hi)
            return AwarenessRules(
                minConfidence = num(r, "minConfidence", d.minConfidence, 0.0, 1.0),
                notifyUrgency = r.optString("notifyUrgency", d.notifyUrgency).takeIf { it in setOf("high", "normal", "off") } ?: d.notifyUrgency,
                contextChars = int(r, "contextChars", d.contextChars, 200, 4000),
                judgeEveryChars = int(r, "judgeEveryChars", d.judgeEveryChars, 40, 4000),
                conversationGapSec = int(r, "conversationGapSec", d.conversationGapSec, 10, 3600),
                maxTokens = int(r, "maxTokens", d.maxTokens, 64, 1024),
                itemsMaxTokens = int(r, "itemsMaxTokens", d.itemsMaxTokens, 64, 1024),
                language = r.optString("language", "").trim().lowercase().take(8),
                sttWords = r.optString("sttWords", "").trim().take(400),
                noSpeechMax = num(r, "noSpeechMax", d.noSpeechMax, 0.0, 1.0),
                vad = Vad(
                    startProb = num(v, "startProb", dv.startProb, 0.05, 0.99),
                    endProb = num(v, "endProb", dv.endProb, 0.01, 0.95),
                    minSpeechMs = int(v, "minSpeechMs", dv.minSpeechMs, 32, 5000),
                    silenceMs = int(v, "silenceMs", dv.silenceMs, 200, 10000),
                    preRollMs = int(v, "preRollMs", dv.preRollMs, 0, 3000),
                    maxSegmentSec = int(v, "maxSegmentSec", dv.maxSegmentSec, 5, 29),
                    minSegmentMs = int(v, "minSegmentMs", dv.minSegmentMs, 100, 10000),
                    energyFloor = num(v, "energyFloor", dv.energyFloor, 0.0, 0.2),
                ),
                lowBattery = int(p, "lowBattery", d.lowBattery, 0, 100),
                criticalBattery = int(p, "criticalBattery", d.criticalBattery, 0, 100),
                queueMaxMinutes = int(r.optJSONObject("queue") ?: JSONObject(), "maxMinutes", d.queueMaxMinutes, 1, 24 * 60),
                transcriptHours = int(r, "transcriptHours", d.transcriptHours, 0, 24 * 30),
                vadAsset = m.optJSONObject("vad")?.optString("asset", "")?.takeIf { it.isNotBlank() } ?: d.vadAsset,
                stt = models(m.optJSONArray("stt")),
                llm = models(m.optJSONArray("llm")),
                judgePrompt = (overPrompt?.takeIf { it.isNotBlank() } ?: prompt).trim(),
                itemsPrompt = (overItems?.takeIf { it.isNotBlank() } ?: itemsPrompt).trim(),
                version = version,
            )
        }

        /** a model entry the app may download: an https address, a SHA-256, a size */
        private fun models(a: JSONArray?): List<Model> = (0 until (a?.length() ?: 0)).mapNotNull { i ->
            val o = a!!.optJSONObject(i) ?: return@mapNotNull null
            val id = o.optString("id", "").trim()
            val url = o.optString("url", "").trim()
            val sha = o.optString("sha256", "").trim().lowercase()
            val bytes = o.optLong("bytes", 0)
            if (!Regex("^[A-Za-z0-9._-]{1,80}$").matches(id) || !url.startsWith("https://") || !Regex("^[0-9a-f]{64}$").matches(sha) || bytes <= 0) return@mapNotNull null
            Model(id, url, sha, bytes, o.optDouble("minRamGb", 0.0).let { if (it.isNaN()) 0.0 else it }, o.optInt("ctx", 2048).coerceIn(512, 8192))
        }

        /** b's keys over a's, objects merged key by key (lists are replaced whole) */
        fun merge(a: JSONObject, b: JSONObject): JSONObject {
            val out = JSONObject(a.toString())
            for (k in b.keys()) {
                val bv = b.get(k)
                val av = out.opt(k)
                out.put(k, if (bv is JSONObject && av is JSONObject) merge(av, bv) else bv)
            }
            return out
        }
    }
}
