package org.uengine.pgptpro

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.URLDecoder

/**
 * The Google sign-in that comes back from the phone's browser (SignInHandoff — change android-google-login-in-app). The vector was sealed by
 * the page's own code (src/appSignIn.js seal, WebCrypto — server/test/appSignIn.test.js with PGL_WRITE_SIGNIN_VECTOR=1) with a throwaway key.
 */
class SignInHandoffTest {
    private val vector = JSONObject(javaClass.classLoader!!.getResource("signin-vector.json").readText())
    private val sealed = vector.getJSONObject("sealed")

    @Test fun opensWhatThePageSealed() {
        val json = SignInHandoff.open(vector.getString("private"), sealed.getString("k"), sealed.getString("iv"), sealed.getString("c"))
        assertNotNull(json)
        val login = SignInHandoff.loginOf(json)!!
        assertEquals(vector.getJSONObject("login").getJSONObject("session").getString("access_token"), JSONObject(login).getJSONObject("session").getString("access_token"))
    }

    @Test fun anotherKeyOrATouchedSealOpensNothing() {
        val other = SignInHandoff.newKeys()
        assertNull(SignInHandoff.open(other.privateB64, sealed.getString("k"), sealed.getString("iv"), sealed.getString("c")))
        val c = sealed.getString("c")
        val touched = (if (c[5] == 'A') 'B' else 'A') + ""
        assertNull(SignInHandoff.open(vector.getString("private"), sealed.getString("k"), sealed.getString("iv"), c.substring(0, 5) + touched + c.substring(6)))
        assertNull(SignInHandoff.open(vector.getString("private"), null, sealed.getString("iv"), c))
        assertNull(SignInHandoff.open(vector.getString("private"), "not base64!", sealed.getString("iv"), c))
    }

    @Test fun onlyASessionWithBothTokensIsTaken() {
        assertNull(SignInHandoff.loginOf(null))
        assertNull(SignInHandoff.loginOf("not json"))
        assertNull(SignInHandoff.loginOf("""{"v":2,"login":{"session":{"access_token":"a","refresh_token":"r"}}}"""))
        assertNull(SignInHandoff.loginOf("""{"v":1,"login":{"session":{"access_token":"a"}}}"""))
        assertNotNull(SignInHandoff.loginOf("""{"v":1,"login":{"session":{"access_token":"a","refresh_token":"r"},"sso":true}}"""))
    }

    @Test fun theWebViewTakesItAsLitesOwnWayBack() {
        val login = """{"session":{"access_token":"a b+c","refresh_token":"r"}}"""
        val u = SignInHandoff.doneUrl("https://acme.process-gpt.io/lite/", "ab".repeat(24), login)
        assertTrue(u.startsWith("https://acme.process-gpt.io/lite/auth/done?n=${"ab".repeat(24)}#%7B"))
        assertFalse(u.substringAfter('#').contains('+'))
        // what the page reads (src/authFragment.js: decodeURIComponent of the fragment)
        assertEquals(login, URLDecoder.decode(u.substringAfter('#'), "UTF-8"))
    }

    @Test fun theStartPageCarriesThePublicKeyInTheFragment() {
        val k = SignInHandoff.newKeys()
        assertEquals("https://x.example/lite/auth/app#k=${k.publicB64}", SignInHandoff.startUrl("https://x.example/lite", k.publicB64))
        assertTrue(Regex("^[A-Za-z0-9_-]{360,800}$").matches(k.publicB64))
        assertTrue(SignInHandoff.validNonce("ab".repeat(24)))
        assertFalse(SignInHandoff.validNonce("xyz"))
        assertFalse(SignInHandoff.validNonce(null))
    }
}
