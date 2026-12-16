package org.uengine.pgptpro.awareness

import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/**
 * The light LLM's judgment of one conversation window: the criteria are the skill's prompt (skills/awareness-clue/prompts/judge.md —
 * the meaning is the model's, not a word list here); this only gives the model the lines, the time and the clues already raised, holds
 * its answer to the clue's JSON shape with a GBNF grammar, and reads it. Two steps:
 *   decide — the situation, the summary, the keywords and the urgency first, `clue` last; how sure it is is not a number it writes but
 *            its own probability of 「true」 over 「false」 at that key (PROBE — ondevice.cpp llmProbe), as the server's judge reads a
 *            choice's probability
 *   items  — only for a clue: what to look after in it, one to three items (prompts/items.md, ITEMS_GRAMMAR)
 * (Measured on five Korean conversations 2026-12-16: a single answer with optional items left them empty, and items before the decision
 *  swayed it — design.md.) Pure — JudgeTest.
 */
object Judge {
    private const val STR = """str ::= "\"" char{0,160} "\""
char ::= [^"\\\x7F\x00-\x1F] | "\\" ["\\/bfnrt]
ws ::= [ \t\n]{0,2}"""
    /** the answer's shape (keys and the closed sets only — what the words mean is the model's) */
    val GRAMMAR = """
root ::= "{" ws "\"situation\":" ws str "," ws "\"summary\":" ws str "," ws "\"keywords\":" ws strs "," ws "\"urgency\":" ws urgency "," ws "\"clue\":" ws bool ws "}"
urgency ::= "\"high\"" | "\"normal\"" | "\"low\""
bool ::= "true" | "false"
strs ::= "[" ws ( str ( "," ws str ){0,4} )? ws "]"
$STR
""".trim()

    /** the second step's shape: one to three items */
    val ITEMS_GRAMMAR = """
root ::= "{" ws "\"items\":" ws "[" ws item ( "," ws item ){0,2} ws "]" ws "}"
item ::= "{" ws "\"kind\":" ws kind "," ws "\"text\":" ws str "," ws "\"when\":" ws str ws "}"
kind ::= "\"appointment\"" | "\"todo\"" | "\"decision\"" | "\"risk\"" | "\"other\""
$STR
""".trim()

    /** the key whose true/false probability is the judgment's weight */
    const val PROBE = "\"clue\":"
    val KINDS = setOf("appointment", "todo", "decision", "risk", "other")
    val URGENCY = listOf("low", "normal", "high")

    data class Item(val kind: String, val text: String, val `when`: String)
    data class Verdict(val situation: String, val items: List<Item>, val summary: String, val keywords: List<String>,
                       val urgency: String, val confidence: Double, val clue: Boolean)

    private fun stamp(at: Long, pattern: String, tz: TimeZone) = SimpleDateFormat(pattern, Locale.KOREA).apply { timeZone = tz }.format(Date(at))

    /** what the model reads after the criteria: now, the clues already raised, the lines (oldest first, with their time) */
    fun userText(w: Conversation.Window, now: Long, tz: TimeZone = TimeZone.getDefault()): String = buildString {
        append("지금: ").append(stamp(now, "yyyy-MM-dd (E) HH:mm", tz)).append('\n')
        if (w.earlier.isNotEmpty()) {
            append("이 대화에서 이미 올린 단서:\n")
            for (e in w.earlier) append("- ").append(e).append('\n')
        }
        append("받아쓴 말(오래된 것부터):\n")
        for (l in w.lines) append('[').append(stamp(l.at, "HH:mm", tz)).append("] ").append(l.text).append('\n')
    }

    /** the second step: the same lines, the clue the first step found → what the model reads */
    fun itemsText(w: Conversation.Window, now: Long, v: Verdict, tz: TimeZone = TimeZone.getDefault()): String =
        userText(w, now, tz) + "\n찾은 단서의 요약: " + v.summary + "\n"

    /** the second step's JSON → the items (none when it is not one) */
    fun parseItems(raw: String?): List<Item> {
        val o = try { JSONObject((raw ?: return emptyList()).trim()) } catch (e: Exception) { return emptyList() }
        return parse(JSONObject().put("items", o.optJSONArray("items") ?: JSONArray()).toString())?.items ?: emptyList()
    }

    /** the model's JSON → a verdict, or null when it is not one (cut off, not JSON) */
    fun parse(raw: String?): Verdict? {
        val o = try { JSONObject((raw ?: return null).trim()) } catch (e: Exception) { return null }
        fun clip(s: String?, n: Int) = (s ?: "").replace(Regex("\\s+"), " ").trim().take(n)
        val items = o.optJSONArray("items") ?: JSONArray()
        return Verdict(
            situation = clip(o.optString("situation"), 120),
            items = (0 until items.length()).mapNotNull { i ->
                val it = items.optJSONObject(i) ?: return@mapNotNull null
                val text = clip(it.optString("text"), 200)
                if (text.isEmpty()) null else Item(it.optString("kind").takeIf { k -> k in KINDS } ?: "other", text, clip(it.optString("when"), 80))
            }.take(3),
            summary = clip(o.optString("summary"), 400),
            keywords = (0 until (o.optJSONArray("keywords")?.length() ?: 0)).map { clip(o.optJSONArray("keywords")!!.optString(it), 40) }.filter { it.isNotEmpty() }.take(5),
            urgency = o.optString("urgency").takeIf { it in URGENCY } ?: "normal",
            confidence = o.optDouble("confidence", 0.0).let { if (it.isNaN()) 0.0 else it.coerceIn(0.0, 1.0) },
            clue = o.optBoolean("clue", false),
        )
    }

    /** the model's probability of 「clue: true」 (-1: not read) → the verdict's weight and decision */
    fun withProbe(v: Verdict, p: Float): Verdict = if (p < 0f) v else v.copy(confidence = p.toDouble().coerceIn(0.0, 1.0), clue = p >= 0.5f)

    /** a verdict worth a clue: the model said so, sure enough, and it says something */
    fun isClue(v: Verdict, rules: AwarenessRules) = v.clue && v.confidence >= rules.minConfidence && (v.summary.isNotEmpty() || v.items.isNotEmpty())

    /**
     * The clue as it goes to Lite (POST /api/awareness/clues through the page): the model's verdict and where it came from — never the
     * audio, never the transcript.
     */
    fun clueJson(v: Verdict, spokenAt: Long, models: JSONObject, id: String = UUID.randomUUID().toString()): JSONObject = JSONObject()
        .put("id", id)
        .put("at", stamp(spokenAt, "yyyy-MM-dd'T'HH:mm:ssXXX", TimeZone.getDefault()))
        .put("situation", v.situation)
        .put("summary", v.summary)
        .put("urgency", v.urgency)
        .put("confidence", Math.round(v.confidence * 100) / 100.0)
        .put("items", JSONArray(v.items.map { JSONObject().put("kind", it.kind).put("text", it.text).put("when", it.`when`) }))
        .put("keywords", JSONArray(v.keywords))
        .put("models", models)
}
