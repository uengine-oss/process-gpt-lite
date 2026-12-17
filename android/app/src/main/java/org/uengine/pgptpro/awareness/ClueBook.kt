package org.uengine.pgptpro.awareness

import org.json.JSONArray
import org.json.JSONObject

/**
 * Whose a clue is — pure, unit-tested (ClueBookTest). A clue is heard on this phone while the app is set to one Lite server; it belongs to
 * that server and to the person signed in there, and only that person's page on that server may take it (a clue is a summary of what was
 * heard: never to another company's server, never into another account's Home).
 *   made   — a new clue keeps the server the app is set to and the person last signed in to it here (empty: nobody yet)
 *   claim  — a page on `server` says `user` is signed in: the first person signed in there takes the clues made before anyone was; when
 *            another person signs in there, the clues nobody owned are dropped (whose they were cannot be told), and `user` is the owner
 *            from now on
 *   pendingFor · sent — only `user`'s clues of `server`, without the phone's own bookkeeping (state · madeAt · server · owner)
 *   prune  — a clue that waited KEEP_DAYS (another server chosen meanwhile, another account) is dropped; of the rest, the newest MAX kept
 */
object ClueBook {
    const val KEEP_DAYS = 7
    const val MAX = 40
    private val BOOK = listOf("state", "madeAt", "server", "owner")

    fun made(clue: JSONObject, server: String, owner: String, now: Long): JSONObject =
        JSONObject(clue.toString()).put("state", "pending").put("madeAt", now).put("server", server).put("owner", owner)

    private fun mine(c: JSONObject, server: String, user: String) =
        c.optString("state") == "pending" && c.optString("server") == server && c.optString("owner") == user

    /** → the clues after the claim; `owners` (server → the person last signed in there) is updated */
    fun claim(clues: List<JSONObject>, owners: JSONObject, server: String, user: String): List<JSONObject> {
        if (server.isEmpty() || user.isEmpty()) return clues
        val before = owners.optString(server, "")
        owners.put(server, user)
        return clues.mapNotNull { c ->
            if (c.optString("state") != "pending" || c.optString("server") != server || c.optString("owner").isNotEmpty()) c
            else if (before.isEmpty() || before == user) JSONObject(c.toString()).put("owner", user)
            else null
        }
    }

    fun pendingFor(clues: List<JSONObject>, server: String, user: String): JSONArray =
        JSONArray(clues.filter { mine(it, server, user) }.map { c -> JSONObject(c.toString()).apply { for (k in BOOK) remove(k) } })

    /** the server took these → sent (only `user`'s of `server`); → the clues after, and how many */
    fun sent(clues: List<JSONObject>, ids: Collection<String>, server: String, user: String): Pair<List<JSONObject>, Int> {
        var n = 0
        val out = clues.map { c -> if (mine(c, server, user) && c.optString("id") in ids) { n++; JSONObject(c.toString()).put("state", "sent") } else c }
        return out to n
    }

    fun prune(clues: List<JSONObject>, now: Long): List<JSONObject> {
        val cut = now - KEEP_DAYS * 86_400_000L
        val pending = clues.filter { it.optString("state") == "pending" && it.optLong("madeAt") >= cut }
        val rest = clues.filter { it.optString("state") != "pending" }.sortedBy { it.optLong("madeAt") }.takeLast(MAX)
        return (pending + rest).sortedBy { it.optLong("madeAt") }
    }
}
