package org.uengine.pgptpro

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The same cases as the desktop app's desktop/test/server.test.js — a person's typing reaches the same server on both apps. */
class ServerAddressTest {
    @Test fun normalizeLikeTheDesktopApp() {
        val cases = mapOf(
            "acme.process-gpt.io/lite" to "https://acme.process-gpt.io/lite",
            " https://acme.process-gpt.io/lite/chat/c/abc?x=1#y " to "https://acme.process-gpt.io/lite",
            "https://acme.process-gpt.io/lite/routines/12" to "https://acme.process-gpt.io/lite",
            "localhost:18080" to "http://localhost:18080",
            "en.localhost:5180/login" to "http://en.localhost:5180",
            "192.168.0.10:18080/" to "http://192.168.0.10:18080",
            "http://localhost:18080/" to "http://localhost:18080",
            "ftp://x" to "",
            "https://user:pw@acme.process-gpt.io" to "",
            "   " to "",
            "https://https://acme.process-gpt.io/lite" to "https://acme.process-gpt.io/lite",
            "https:// https://acme.process-gpt.io/lite/chat" to "https://acme.process-gpt.io/lite",
            // a company name alone, a half-typed scheme, spaces, ".process-gpt" without ".io"
            "acme" to "https://acme.process-gpt.io", "ACME" to "https://acme.process-gpt.io", "acme/lite" to "https://acme.process-gpt.io/lite",
            "acme." to "https://acme.process-gpt.io", "acme.process-gpt" to "https://acme.process-gpt.io",
            "https//acme" to "https://acme.process-gpt.io", "http;//acme" to "https://acme.process-gpt.io",
            "https:/acme.process-gpt.io/lite/chat" to "https://acme.process-gpt.io/lite",
            "  https:// acme . process-gpt.io / lite " to "https://acme.process-gpt.io/lite",
            "http://acme.process-gpt.io/lite" to "https://acme.process-gpt.io/lite",
            // what is not a company name stays as it is
            "192.168.0.5:8080" to "http://192.168.0.5:8080", "myhost.local" to "http://myhost.local",
            "https://lite.example.com/lite" to "https://lite.example.com/lite", "http://10.0.0.3:5390" to "http://10.0.0.3:5390",
            "" to "",
        )
        for ((input, want) in cases) assertEquals(input, want, ServerAddress.normalize(input))
    }

    @Test fun aBareCompanyDomainAlsoTriesLite() {
        assertEquals(listOf("https://acme.process-gpt.io", "https://acme.process-gpt.io/lite"), ServerAddress.candidates("acme.process-gpt.io"))
        assertEquals(listOf("https://acme.process-gpt.io/lite"), ServerAddress.candidates("acme.process-gpt.io/lite"))
        assertEquals(emptyList<String>(), ServerAddress.candidates("ftp://x"))
    }

    @Test fun checkFindsLiteBehindTheGateway() {
        val seen = mutableListOf<String>()
        val r = ServerAddress.check("acme") { u ->
            seen += u
            if (u == "https://acme.process-gpt.io/api/config") ServerAddress.Probe(200, "<html>ProcessGPT</html>")
            else ServerAddress.Probe(200, """{"google":false,"demoLogin":false}""")
        }
        assertEquals("https://acme.process-gpt.io/lite", r.server)
        assertEquals(listOf("https://acme.process-gpt.io/api/config", "https://acme.process-gpt.io/lite/api/config"), seen)
    }

    @Test fun checkSaysWhyItFailed() {
        assertEquals(ServerAddress.Reason.EMPTY, ServerAddress.check("  ") { ServerAddress.Probe(200, "{}") }.reason)
        assertEquals(ServerAddress.Reason.UNREACHABLE, ServerAddress.check("localhost:1") { throw java.io.IOException("refused") }.reason)
        assertEquals(ServerAddress.Reason.AUTH, ServerAddress.check("x.trycloudflare.com") { ServerAddress.Probe(401, null) }.reason)
        assertEquals(ServerAddress.Reason.NOT_LITE, ServerAddress.check("example.com/lite") { ServerAddress.Probe(200, """{"hello":1}""") }.reason)
        assertTrue(ServerAddress.isLiteConfig("""{"vault":true}"""))
        assertFalse(ServerAddress.isLiteConfig("[1]"))
    }
}
