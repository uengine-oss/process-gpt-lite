package org.uengine.pgptpro.awareness

/**
 * The transcribed lines of one conversation and when they are judged — pure, unit-tested (ConversationTest). Lines come in the order
 * they were spoken (live, or drained from the queue on the charger — then they are hours old); `at` is when they were spoken.
 *   a line spoken more than gapMs after the one before starts a new conversation → the earlier one is judged if it has words not judged
 *   a conversation that grew by judgeEveryChars is judged again (its newest contextChars), so a long meeting is not judged only at its end
 *   due(now) — the newest line is gapMs old and not judged: the conversation went quiet, judge it (asked when no speech is waiting)
 * Each window carries the clues already raised in this conversation, so the model does not raise the same one twice.
 */
class Conversation(private val gapMs: Long, private val judgeEveryChars: Int, private val contextChars: Int) {
    data class Line(val at: Long, val text: String)
    data class Window(val lines: List<Line>, val earlier: List<String>)

    private val lines = ArrayList<Line>()
    private val raised = ArrayList<String>()
    private var unjudged = 0

    val size get() = lines.size

    fun add(line: Line): List<Window> {
        val text = line.text.trim()
        if (text.isEmpty()) return emptyList()
        val out = ArrayList<Window>()
        val last = lines.lastOrNull()
        if (last != null && line.at - last.at > gapMs) {
            if (unjudged > 0) out.add(window())
            lines.clear(); raised.clear(); unjudged = 0
        }
        lines.add(Line(line.at, text))
        unjudged += text.length
        if (unjudged >= judgeEveryChars) out.add(window())
        return out
    }

    /** the conversation went quiet (its newest line is gapMs old) with words not judged → its window */
    fun due(now: Long): Window? {
        val last = lines.lastOrNull() ?: return null
        return if (unjudged > 0 && now - last.at >= gapMs) window() else null
    }

    /** a clue raised from this conversation (its summary): shown to the model as 「이미 올린 단서」 next time */
    fun raisedClue(summary: String) { if (summary.isNotBlank()) raised.add(summary.take(200)) }

    // the newest lines up to contextChars — marks them judged
    private fun window(): Window {
        unjudged = 0
        val picked = ArrayList<Line>()
        var n = 0
        for (l in lines.asReversed()) {
            if (picked.isNotEmpty() && n + l.text.length > contextChars) break
            picked.add(if (l.text.length > contextChars) l.copy(text = l.text.takeLast(contextChars)) else l)
            n += l.text.length
        }
        return Window(picked.asReversed().toList(), raised.takeLast(5))
    }
}
