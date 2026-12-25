package org.uengine.pgptpro

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.webkit.CookieManager
import android.webkit.HttpAuthHandler
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import org.uengine.pgptpro.awareness.AwarenessService
import org.uengine.pgptpro.awareness.AwarenessSetup
import org.uengine.pgptpro.awareness.AwarenessStore

/**
 * Process GPT Lite's mobile web, full screen, from the server the user chose (SetupActivity — the desktop app's way of choosing).
 * The app adds what a browser tab lacks: file upload, mic/camera for voice input, the back button walking the web history,
 * pull to refresh, the server's basic-auth gate answered from settings, and window.AndroidBridge — among others the strong
 * alarm (강력 알람): the page hands over a routine's `alarm_strong` notice (src/androidAlarm.js) and the phone rings until
 * 「받음」 (AlarmService · AlarmActivity); the answered ids go back to the page (takeAcked), which tells the server — and 길 안내: a plan's
 * 「길 안내」 opens 네이버 지도 · 카카오맵 · the phone's map apps on the words of its place (navApps · openNav · openNavStore — NavApps · NavLauncher),
 * or on a route to the place itself — those three, 티맵, 카카오내비 (openRoute · navKeyHash — NavApps.checkRoute · NavLauncher.openRoute · KakaoNavi).
 */
class MainActivity : AppCompatActivity() {
    companion object {
        const val EXTRA_OPEN = "open"
        /** the Google sign-in the app started came back (LinkActivity · SignInHandoff): the session's JSON, and the page's value for it */
        const val EXTRA_SIGNED_IN = "signed_in"
        const val EXTRA_SIGNED_IN_N = "signed_in_n"
        const val EXTRA_SIGN_IN_FAILED = "sign_in_failed"
    }
    private lateinit var web: WebView
    private lateinit var swipe: SwipeRefreshLayout
    private lateinit var prefs: Prefs
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingPermission: PermissionRequest? = null

    private val pickFiles = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        fileCallback?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data))
        fileCallback = null
    }
    private val askRuntime = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { granted ->
        val req = pendingPermission ?: return@registerForActivityResult
        pendingPermission = null
        val ok = req.resources.filter { res ->
            when (res) {
                PermissionRequest.RESOURCE_AUDIO_CAPTURE -> granted[Manifest.permission.RECORD_AUDIO] == true || has(Manifest.permission.RECORD_AUDIO)
                PermissionRequest.RESOURCE_VIDEO_CAPTURE -> granted[Manifest.permission.CAMERA] == true || has(Manifest.permission.CAMERA)
                else -> false
            }
        }
        if (ok.isEmpty()) req.deny() else req.grant(ok.toTypedArray())
    }

    private fun has(p: String) = ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        if (prefs.serverUrl.isEmpty()) {
            startActivity(Intent(this, SetupActivity::class.java)); finish(); return
        }
        WebView.setWebContentsDebuggingEnabled(true)
        web = WebView(this)
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            loadWithOverviewMode = true
            useWideViewPort = true
            userAgentString = "$userAgentString pgpt-pro-android/${BuildConfigLite.VERSION} pgpt-lite-android/${BuildConfigLite.VERSION}"
        }
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true)
        web.addJavascriptInterface(Bridge(), "AndroidBridge")
        web.webViewClient = Client()
        web.webChromeClient = Chrome()

        swipe = SwipeRefreshLayout(this).apply {
            addView(web)
            setOnRefreshListener { web.reload() }
            // only pull to refresh from the very top, so scrolling chat lists still works
            setOnChildScrollUpCallback { _, _ -> web.scrollY > 0 }
        }
        setContentView(swipe)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { if (web.canGoBack()) web.goBack() else finish() }
        })
        val open = intent.getStringExtra(EXTRA_OPEN).orEmpty()
        val signedIn = signInPage(intent)
        if (signedIn != null) web.loadUrl(signedIn)
        else if (savedInstanceState != null) web.restoreState(savedInstanceState) else web.loadUrl(prefs.serverUrl + (inApp(open) ?: "/chat"))
        askNotifications()
    }

    // a path inside the web app (an alarm's place), never another site
    private fun inApp(path: String) = if (path.startsWith("/") && !path.startsWith("//")) path else null

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        signInPage(intent)?.let { if (::web.isInitialized) web.loadUrl(it); return }
        inApp(intent.getStringExtra(EXTRA_OPEN).orEmpty())?.let { if (::web.isInitialized) web.loadUrl(prefs.serverUrl + it) }
    }

    // back from the phone's browser with the Google sign-in (LinkActivity): the page takes it on /auth/done as Lite's own sign-in — or the
    // sign-in screen says it did not finish (the app's own words)
    private fun signInPage(intent: Intent?): String? {
        val login = intent?.getStringExtra(EXTRA_SIGNED_IN)
        val n = intent?.getStringExtra(EXTRA_SIGNED_IN_N)
        if (login != null && SignInHandoff.validNonce(n)) { intent.removeExtra(EXTRA_SIGNED_IN); return SignInHandoff.doneUrl(prefs.serverUrl, n!!, login) }
        if (intent?.getBooleanExtra(EXTRA_SIGN_IN_FAILED, false) == true) {
            intent.removeExtra(EXTRA_SIGN_IN_FAILED)
            return prefs.serverUrl + "/login?error=" + Uri.encode(getString(R.string.sign_in_not_finished))
        }
        return null
    }

    /** the Google sign-in in the phone's browser — a Custom Tab, or any browser when none offers one (SignInHandoff) */
    private fun openSignIn(url: String) {
        val uri = Uri.parse(url)
        try { androidx.browser.customtabs.CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(this, uri) }
        catch (e: Exception) { try { startActivity(Intent(Intent.ACTION_VIEW, uri)) } catch (_: Exception) { } }
    }

    // answered on the alarm screen while the page was behind it: the page sends them to the server now — and the clues 상시 상황인식
    // judged meanwhile (src/androidAwareness.js)
    override fun onResume() {
        super.onResume()
        if (::web.isInitialized) web.evaluateJavascript("window.dispatchEvent(new Event('pgl:alarm-acked'));window.dispatchEvent(new Event('pgl:awareness-clue'))", null)
    }

    // a clue judged while the page is open: the page gives it to the server now
    private val clueReceiver = object : android.content.BroadcastReceiver() {
        override fun onReceive(c: android.content.Context, i: Intent) {
            if (::web.isInitialized) web.evaluateJavascript("window.dispatchEvent(new Event('pgl:awareness-clue'))", null)
        }
    }

    // allowed: the strong alarm is told of once, in a line, here — its long explanation is in 「서버 · 알람 설정」, not on the first screen
    // (change android-server-select-screen)
    private val askPost = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) android.widget.Toast.makeText(this, R.string.alarm_after_allow, android.widget.Toast.LENGTH_LONG).show()
    }
    // Android 13+: notifications are off until allowed — a strong alarm needs its notification (the full-screen one)
    private fun askNotifications() {
        if (Build.VERSION.SDK_INT >= 33 && !has(Manifest.permission.POST_NOTIFICATIONS) && !prefs.askedNotifications) {
            prefs.askedNotifications = true
            askPost.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    override fun onSaveInstanceState(outState: Bundle) { super.onSaveInstanceState(outState); if (::web.isInitialized) web.saveState(outState) }
    override fun onPause() { super.onPause(); CookieManager.getInstance().flush() }

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val target = request.url
            val home = Uri.parse(prefs.serverUrl)
            // links to other sites (a document link, a YouTube video) open in the browser
            if (target.host != null && target.host != home.host && (target.scheme == "http" || target.scheme == "https")) {
                startActivity(Intent(Intent.ACTION_VIEW, target)); return true
            }
            return false
        }
        override fun onPageFinished(view: WebView, url: String) { swipe.isRefreshing = false }
        override fun onReceivedHttpAuthRequest(view: WebView, handler: HttpAuthHandler, host: String, realm: String) {
            if (prefs.authUser.isNotEmpty()) handler.proceed(prefs.authUser, prefs.authPass) else { handler.cancel(); showError(getString(R.string.error_auth_needed)) }
        }
        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) showError(getString(R.string.error_unreachable, error.description))
        }
    }

    private inner class Chrome : WebChromeClient() {
        override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            fileCallback?.onReceiveValue(null)
            fileCallback = callback
            return try { pickFiles.launch(params.createIntent()); true } catch (e: Exception) { fileCallback = null; false }
        }
        override fun onPermissionRequest(request: PermissionRequest) {
            val need = request.resources.mapNotNull {
                when (it) {
                    PermissionRequest.RESOURCE_AUDIO_CAPTURE -> Manifest.permission.RECORD_AUDIO
                    PermissionRequest.RESOURCE_VIDEO_CAPTURE -> Manifest.permission.CAMERA
                    else -> null
                }
            }
            runOnUiThread {
                if (need.all { has(it) }) request.grant(request.resources)
                else { pendingPermission = request; askRuntime.launch(need.toTypedArray()) }
            }
        }
    }

    /** window.AndroidBridge — what the web app can ask the app. */
    private inner class Bridge {
        @JavascriptInterface fun getAppVersion(): String = BuildConfigLite.VERSION
        @JavascriptInterface fun getServerUrl(): String = prefs.serverUrl
        /** process-gpt's frontend asks for a push token; empty until FCM is wired in. */
        @JavascriptInterface fun getFcmToken(): String = ""
        @JavascriptInterface fun openSettings() { runOnUiThread { startActivity(Intent(this@MainActivity, SetupActivity::class.java)) } }
        /** 「Google로 계속하기」 (src/appSignIn.js): n — the page's value for this sign-in. A key pair for it, then the phone's browser opens
         *  <server>/auth/app with the public key → "open" | "bad" */
        @JavascriptInterface fun signInOutside(n: String?): String {
            if (!SignInHandoff.validNonce(n)) return "bad"
            val keys = SignInHandoff.newKeys()
            SignInStore(applicationContext).put(n!!, keys.privateB64)
            val url = SignInHandoff.startUrl(prefs.serverUrl, keys.publicB64)
            runOnUiThread { openSignIn(url) }
            return "open"
        }

        /** A strong alarm (one 아주 긴급 notice as JSON {id, title, text, url, level}) → "ring" | "ringing" | "answered" | "bad" — or "notified"
         *  when 방해 금지 is on and the person chose a notification only then (NoticePolicy) */
        @JavascriptInterface fun raiseAlarm(json: String?): String {
            val alarm = Alarm.parse(json) ?: return "bad"
            if (NoticePolicy.decide(Notice.URGENT, NoticeStore(applicationContext).settings, NoticeNotifier.dndOn(applicationContext), isFront) == "loud") {
                if (NoticeStore(applicationContext).first(alarm.id)) NoticeNotifier.post(applicationContext, Notice(alarm.id, alarm.title, alarm.text, alarm.url, Notice.URGENT), loud = true)
                return "notified"
            }
            val d = AlarmService.raise(applicationContext, alarm)
            // the page is in front: the alarm screen opens at once (from the background the full-screen notification opens it)
            if (d == "ring" && isFront) runOnUiThread { startActivity(AlarmActivity.intent(this@MainActivity, alarm.id)) }
            return d
        }
        /** A 보통 · 참고 notice (JSON {id, title, text, url, level}) → what the phone did: "loud" · "quiet" · "none" · "seen" (handed over before)
         *  · "bad" (not a notice, or 아주 긴급 — that is raiseAlarm's) — by the person's choices for each level (NoticePolicy ·
         *  「서버 · 알람 설정」 › 알림 등급) */
        @JavascriptInterface fun notifyNotice(json: String?): String {
            val n = Notice.parse(json) ?: return "bad"
            val store = NoticeStore(applicationContext)
            val d = NoticePolicy.decideNotice(n.level, store.settings, isFront)
            if (d == "bad") return d
            if (!store.first(n.id)) return "seen"
            if (d == "loud" || d == "quiet") NoticeNotifier.post(applicationContext, n, loud = d == "loud")
            return d
        }
        /** The alarm ids answered here that the page has not sent to the server yet, as a JSON array — each handed over once. */
        @JavascriptInterface fun takeAcked(): String = org.json.JSONArray(AlarmStore(applicationContext).takeUnsent()).toString()
        /** What this phone allows for a strong alarm (the page's settings show it). */
        @JavascriptInterface fun alarmSupport(): String = AlarmSetup.support(applicationContext).toString()
        @JavascriptInterface fun openAlarmSettings() { runOnUiThread { startActivity(Intent(this@MainActivity, SetupActivity::class.java).putExtra(SetupActivity.EXTRA_ALARM, true)) } }

        // ---- 상시 상황인식 (src/androidAwareness.js) ----
        /** what this phone can and does: {awareness, supported, on, state, reason, pending, skill} */
        @JavascriptInterface fun awarenessSupport(): String = AwarenessSetup.support(applicationContext).toString()
        /** the clues judged here for this server and the person signed in on the page (`user` — the session's subject), not given to the
         *  server yet (a JSON array) — kept until cluesSent. No one signed in: none. Another server's or another person's: never. */
        @JavascriptInterface fun pendingClues(user: String?): String =
            if (user.isNullOrBlank()) "[]" else AwarenessStore(applicationContext).pendingFor(prefs.serverUrl, user.trim()).toString()
        /** the ids the server took (a JSON array) → no longer pending; → how many */
        @JavascriptInterface fun cluesSent(json: String?, user: String?): Int {
            val a = try { org.json.JSONArray(json ?: "[]") } catch (e: Exception) { return 0 }
            if (user.isNullOrBlank()) return 0
            return AwarenessStore(applicationContext).sent((0 until a.length()).map { a.optString(it) }.filter { it.isNotEmpty() }, prefs.serverUrl, user.trim())
        }
        /** the company's awareness-clue skill ({version, rules, prompts}, GET /api/awareness/skill) → "new" | "same" | "bad" */
        @JavascriptInterface fun setAwarenessSkill(json: String?): String {
            val s = AwarenessStore(applicationContext)
            if (json.isNullOrBlank()) return "bad"
            val before = s.skillVersion()
            return if (s.putSkill(json)) { AwarenessService.instance?.kick(); "new" } else if (before.isNotEmpty()) "same" else "bad"
        }
        @JavascriptInterface fun openAwarenessSettings() { runOnUiThread { startActivity(Intent(this@MainActivity, SetupActivity::class.java).putExtra(SetupActivity.EXTRA_AWARENESS, true)) } }

        // 길 안내 (src/navLink.js, spec android-app 「앱은 정해 둔 길 안내 앱만 연다」): the page names an app of NavApps.KNOWN and the words —
        // never a link, an intent or a package; the link is this app's own (NavApps.linkFor)
        /** [{id, installed}] — 네이버 지도 · 카카오맵 · the phone's map apps (geo:) on this phone */
        @JavascriptInterface fun navApps(): String = NavLauncher.installed(applicationContext)
        /** {app, query} → "opened" | "missing" | "bad" */
        @JavascriptInterface fun openNav(json: String?): String {
            val ask = NavApps.check(json) ?: return "bad"
            return NavLauncher.open(this@MainActivity, ask)
        }
        /** the app's Play store page → "opened" | "missing" | "bad" */
        @JavascriptInterface fun openNavStore(id: String?): String = NavLauncher.openStore(this@MainActivity, id)
        // 바로 길 안내 (change android-nav-direct-route): a route to a place the server found — the page names the app of NavApps.ROUTE, the
        // place's name and coordinates, Kakao's place id, and 티맵 · 카카오내비's app key; the link (or the Kakao SDK call) is this app's own
        /** {app, name, lat, lon, id?, key?} → "opened" | "missing" | "bad" */
        @JavascriptInterface fun openRoute(json: String?): String {
            val r = NavApps.checkRoute(json) ?: return "bad"
            return NavLauncher.openRoute(this@MainActivity, r)
        }
        /** this app's key hash as Kakao reads it — what a company registers for 카카오내비 (설정 › 시스템 설정 › 지도 키) */
        @JavascriptInterface fun navKeyHash(): String = KakaoNavi.keyHash(applicationContext)
    }

    @Volatile private var isFront = false
    override fun onStart() {
        super.onStart(); isFront = true
        ContextCompat.registerReceiver(this, clueReceiver, android.content.IntentFilter(AwarenessService.BROADCAST_CLUE), ContextCompat.RECEIVER_NOT_EXPORTED)
    }
    override fun onStop() { super.onStop(); isFront = false; try { unregisterReceiver(clueReceiver) } catch (_: Exception) {} }

    private fun showError(text: String) {
        val dp = resources.displayMetrics.density
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setPadding((28 * dp).toInt(), 0, (28 * dp).toInt(), 0)
            setBackgroundColor(Color.parseColor("#F4F4F1"))
            addView(TextView(context).apply { this.text = text; textSize = 16f; gravity = Gravity.CENTER; setTextColor(Color.parseColor("#3D3D3A")) })
            addView(Button(context).apply { this.text = getString(R.string.error_retry); isAllCaps = false; setOnClickListener { setContentView(swipe); web.loadUrl(prefs.serverUrl + "/chat") } })
            addView(Button(context).apply { this.text = getString(R.string.change_server); isAllCaps = false; setOnClickListener { startActivity(Intent(this@MainActivity, SetupActivity::class.java)) } })
        }
        (swipe.parent as? FrameLayout)?.removeView(swipe)
        setContentView(box)
    }
}

/** Version string without enabling the BuildConfig feature. */
object BuildConfigLite { const val VERSION = "0.3.2" }  // (with versionName in app/build.gradle.kts)
