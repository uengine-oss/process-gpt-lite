package org.uengine.pgptpro

import android.content.Context
import org.json.JSONObject
import java.net.URLEncoder
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.spec.MGF1ParameterSpec
import java.security.spec.PKCS8EncodedKeySpec
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.OAEPParameterSpec
import javax.crypto.spec.PSource
import javax.crypto.spec.SecretKeySpec

/**
 * Google 로그인 from the app (change android-google-login-in-app). Google refuses its sign-in inside a WebView, so the page asks the app
 * (AndroidBridge.signInOutside(n) — src/appSignIn.js), and the app opens `<server>/auth/app#k=<public key>` in a Custom Tab: the phone's
 * browser signs in to Google, and Lite there seals the session with this key pair's public key and hands it to this app's package
 * (`intent://signin?…;scheme=pgptlite;package=org.uengine.pgptpro`, LinkActivity). Here the private key opens it once and the WebView loads
 * `<server>/auth/done?n=<the page's value>#<the session>` — Lite's own way back, so the page takes it with the checks it always makes.
 *   · one key pair per sign-in, kept with the page's value for TTL_MS and dropped once a sealed sign-in opens with it
 *   · RSA-OAEP (SHA-256 · MGF1 SHA-256) wraps an AES-GCM-256 key; the session is under that key — what WebCrypto makes on the page
 *   · the browser keeps no session of it; another app that sees the address sees only what this private key opens
 */
object SignInHandoff {
    const val SCHEME = "pgptlite"
    const val TTL_MS = 15 * 60 * 1000L
    private val NONCE = Regex("^[0-9a-f]{32,128}$")
    private val B64U = Regex("^[A-Za-z0-9_-]+$")
    private val enc = Base64.getUrlEncoder().withoutPadding()
    private val dec = Base64.getUrlDecoder()

    /** the page's value for its sign-in (src/signInNonce.js startSignIn — hex) */
    fun validNonce(n: String?) = n != null && NONCE.matches(n)

    class Keys(val publicB64: String, val privateB64: String)

    /** a key pair for one sign-in: the public key (SPKI) goes to the browser, the private one (PKCS#8) stays on this phone */
    fun newKeys(): Keys {
        val kp = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }.generateKeyPair()
        return Keys(enc.encodeToString(kp.public.encoded), enc.encodeToString(kp.private.encoded))
    }

    /** the page the Custom Tab opens (AppSignIn.vue); the key in the fragment, which no server sees */
    fun startUrl(server: String, publicB64: String) = server.trimEnd('/') + "/auth/app#k=" + publicB64

    /** the sealed sign-in (k · iv · c, base64url — src/appSignIn.js seal) → its JSON, or null when this key does not open it */
    fun open(privateB64: String, k: String?, iv: String?, c: String?): String? {
        if (k == null || iv == null || c == null || !B64U.matches(k) || !B64U.matches(iv) || !B64U.matches(c)) return null
        return try {
            val priv = KeyFactory.getInstance("RSA").generatePrivate(PKCS8EncodedKeySpec(dec.decode(privateB64)))
            val rsa = Cipher.getInstance("RSA/ECB/OAEPPadding")
            rsa.init(Cipher.DECRYPT_MODE, priv, OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA256, PSource.PSpecified.DEFAULT))
            val aesKey = rsa.doFinal(dec.decode(k))
            if (aesKey.size != 32) return null
            val ivBytes = dec.decode(iv)
            if (ivBytes.size != 12) return null
            val aes = Cipher.getInstance("AES/GCM/NoPadding")
            aes.init(Cipher.DECRYPT_MODE, SecretKeySpec(aesKey, "AES"), GCMParameterSpec(128, ivBytes))
            String(aes.doFinal(dec.decode(c)), Charsets.UTF_8)
        } catch (e: Exception) { null }
    }

    /** the sign-in inside what was opened ({v: 1, login: {session: {access_token, refresh_token, …}, user?, sso?}}) as JSON, or null */
    fun loginOf(json: String?): String? {
        val o = try { JSONObject(json ?: return null) } catch (e: Exception) { return null }
        if (o.optInt("v") != 1) return null
        val login = o.optJSONObject("login") ?: return null
        val s = login.optJSONObject("session") ?: return null
        if (s.optString("access_token").isEmpty() || s.optString("refresh_token").isEmpty()) return null
        return login.toString()
    }

    /** where the WebView takes it: Lite's own way back (lib/googleConnect.js loginDoneUrlOf — encodeURIComponent of the JSON) */
    fun doneUrl(server: String, n: String, login: String) =
        server.trimEnd('/') + "/auth/done?n=" + n + "#" + URLEncoder.encode(login, "UTF-8").replace("+", "%20")
}

/** The sign-in under way: the page's value and the private key, for SignInHandoff.TTL_MS — taken once. App-private storage only. */
class SignInStore(context: Context) {
    private val sp = context.getSharedPreferences("pgpt-sign-in", Context.MODE_PRIVATE)
    class Pending(val n: String, val privateB64: String, val at: Long)

    fun put(n: String, privateB64: String, now: Long = System.currentTimeMillis()) {
        sp.edit().putString("n", n).putString("key", privateB64).putLong("at", now).apply()
    }
    /** the sign-in under way if it is still in time (not dropped: a sealed sign-in that does not open with it leaves it for the real one) */
    fun peek(now: Long = System.currentTimeMillis()): Pending? {
        val n = sp.getString("n", null) ?: return null
        val key = sp.getString("key", null) ?: return null
        val at = sp.getLong("at", 0)
        if (now < at || now - at > SignInHandoff.TTL_MS) { drop(); return null }
        return Pending(n, key, at)
    }
    fun drop() { sp.edit().clear().apply() }
}
