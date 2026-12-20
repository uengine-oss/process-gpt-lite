package org.uengine.pgptpro

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/**
 * The app's own addresses from the phone's browser (scheme `pgptlite`, sent by Lite's pages as intent:// addresses for this package only —
 * src/appSignIn.js), opened in MainActivity's task (the Custom Tab above it goes):
 *   pgptlite://signin?v=1&k=…&iv=…&c=…   the Google sign-in the app started (SignInHandoff) — opened with the key of the sign-in under way,
 *                                        then the WebView takes it on /auth/done; ?error=1 or a sealed sign-in that does not open → the
 *                                        sign-in screen says so in the app's own words (nothing from the address is shown); with no sign-in
 *                                        under way the app only comes forward
 *   pgptlite://open?path=/…&server=…     「앱에서 열기」: that place inside Lite (its path only), when it is the server this app has chosen
 */
class LinkActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val main = Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val u: Uri? = intent?.data
        if (u?.scheme == SignInHandoff.SCHEME) when (u.host) {
            "signin" -> signIn(u, main)
            "open" -> {
                // the place only (its path — no query, no fragment: a page cannot put words on the app's screens this way), and only on
                // the server this app has chosen; otherwise the app just opens
                val path = u.getQueryParameter("path").orEmpty().substringBefore('?').substringBefore('#')
                val server = u.getQueryParameter("server").orEmpty().trimEnd('/')
                if (server.isNotEmpty() && server == Prefs(this).serverUrl.trimEnd('/')) main.putExtra(MainActivity.EXTRA_OPEN, path)
            }
        }
        startActivity(main)
        finish()
    }

    private fun signIn(u: Uri, main: Intent) {
        val store = SignInStore(this)
        // no sign-in under way here (none started, or its 15 minutes are over): nothing to finish — the app just comes forward (another
        // page cannot send the app to its sign-in screen this way)
        val pending = store.peek() ?: return
        if (u.getQueryParameter("error") != null) { main.putExtra(MainActivity.EXTRA_SIGN_IN_FAILED, true); return }
        val login = SignInHandoff.loginOf(SignInHandoff.open(pending.privateB64, u.getQueryParameter("k"), u.getQueryParameter("iv"), u.getQueryParameter("c")))
        if (login == null) { main.putExtra(MainActivity.EXTRA_SIGN_IN_FAILED, true); return }
        store.drop()
        main.putExtra(MainActivity.EXTRA_SIGNED_IN, login).putExtra(MainActivity.EXTRA_SIGNED_IN_N, pending.n)
    }
}
