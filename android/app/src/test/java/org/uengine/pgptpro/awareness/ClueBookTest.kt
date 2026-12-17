package org.uengine.pgptpro.awareness

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Whose a clue is: the server it was heard for and the person signed in there — never another company's server or another account (AW-J). */
class ClueBookTest {
    private val a = "https://acme.process-gpt.io/lite"
    private val b = "https://other.process-gpt.io/lite"
    private fun clue(id: String) = JSONObject().put("id", id).put("summary", "s")

    @Test fun onlyThePersonOfThatServerTakesIt() {
        val owners = JSONObject().put(a, "u1")
        var list = listOf(ClueBook.made(clue("c1"), a, "u1", 1000), ClueBook.made(clue("c2"), b, "u9", 1000))
        list = ClueBook.claim(list, owners, a, "u1")
        assertEquals(listOf("c1"), ids(ClueBook.pendingFor(list, a, "u1")))
        // another person on the same server, another server: nothing
        assertTrue(ClueBook.pendingFor(list, a, "u2").length() == 0)
        assertTrue(ClueBook.pendingFor(list, b, "u1").length() == 0)
        // what the page gets carries no bookkeeping
        val got = ClueBook.pendingFor(list, a, "u1").getJSONObject(0)
        assertEquals(setOf("id", "summary"), got.keys().asSequence().toSet())
    }

    @Test fun cluesMadeBeforeAnyoneSignedInGoToTheFirstPerson() {
        val owners = JSONObject()
        var list = listOf(ClueBook.made(clue("c1"), a, "", 1000))
        list = ClueBook.claim(list, owners, a, "u1")
        assertEquals("u1", owners.getString(a))
        assertEquals(listOf("c1"), ids(ClueBook.pendingFor(list, a, "u1")))
    }

    @Test fun whenAnotherPersonSignsInTheUnownedAreDropped() {
        val owners = JSONObject().put(a, "u1")
        var list = listOf(ClueBook.made(clue("mine"), a, "u1", 1000), ClueBook.made(clue("nobody"), a, "", 1000))
        list = ClueBook.claim(list, owners, a, "u2")
        assertEquals(listOf("mine"), list.map { it.getString("id") })
        assertTrue(ClueBook.pendingFor(list, a, "u2").length() == 0)
        assertEquals("u2", owners.getString(a))
    }

    @Test fun sentOnlyMineAndOldOnesGo() {
        var list = listOf(ClueBook.made(clue("c1"), a, "u1", 1000), ClueBook.made(clue("c2"), a, "u2", 1000))
        val (after, n) = ClueBook.sent(list, listOf("c1", "c2"), a, "u1")
        assertEquals(1, n)
        assertEquals(listOf("sent", "pending"), after.map { it.getString("state") })
        // a clue that waited a week is dropped; sent ones are kept up to MAX
        val week = ClueBook.KEEP_DAYS * 86_400_000L
        list = ClueBook.prune(after, 1000 + week + 1)
        assertEquals(listOf("c1"), list.map { it.getString("id") })
    }

    private fun ids(a: org.json.JSONArray) = (0 until a.length()).map { a.getJSONObject(it).getString("id") }
}
