package org.uengine.pgptpro

import org.json.JSONObject
import java.net.URLEncoder

/**
 * 길 안내 (spec android-app 「앱은 정해 둔 길 안내 앱만 연다」, change android-context-app-links): the map apps this app opens for the web
 * app's 「길 안내」 (src/navLink.js — window.AndroidBridge.openNav), and the one link each is opened with — built here from the official
 * docs' shape, the page names only the app and the words:
 *   naver    — 네이버 지도, NAVER Cloud 「지도 앱 연동 URL Scheme」: nmap://search?query=<words>&appname=<this app's applicationId>
 *   kakaomap — 카카오맵, Kakao 지도 Android v2 「URL Scheme」: kakaomap://search?q=<words>
 *   system   — the phone's map apps, Android common intents 「Show a location on a map」: geo:0,0?q=<words> (the phone picks or asks)
 * The page never gives a link, an intent or a package: what it hands over is checked here (an app of this list, words of 1..100 characters)
 * and anything else is refused ("bad"). Pure — the JVM tests read it (NavAppsTest); NavLauncher opens it.
 */
object NavApps {
    data class App(val id: String, val pkg: String?)

    val KNOWN = listOf(App("naver", "com.nhn.android.nmap"), App("kakaomap", "net.daum.android.map"), App("system", null))
    const val MAX_QUERY = 100

    data class Ask(val app: App, val query: String)

    fun app(id: String?): App? = KNOWN.firstOrNull { it.id == id }

    /** The page's JSON {app, query} → what to open, or null (an app not on the list, no words, words over 100 characters, not JSON). */
    fun check(json: String?): Ask? {
        val o = try { JSONObject(json ?: return null) } catch (e: Exception) { return null }
        val app = app(o.optString("app", "")) ?: return null
        val query = o.optString("query", "").replace(Regex("\\s+"), " ").trim()
        if (query.isEmpty() || query.length > MAX_QUERY) return null
        return Ask(app, query)
    }

    /** Encoded as a URI query value — every reserved character (& = # ?) stays part of the words; a space is %20. */
    fun enc(s: String): String = URLEncoder.encode(s, "UTF-8").replace("+", "%20")

    /** The one link an app is opened with. appId: this app's applicationId (네이버 지도's required `appname`). */
    fun linkFor(app: App, query: String, appId: String): String = when (app.id) {
        "naver" -> "nmap://search?query=${enc(query)}&appname=${enc(appId)}"
        "kakaomap" -> "kakaomap://search?q=${enc(query)}"
        else -> "geo:0,0?q=${enc(query)}"
    }

    /** The app's page in the Play store: the store app's link first, its web page when there is no store app — null for `system`. */
    fun storeLinks(id: String?): List<String>? {
        val pkg = app(id)?.pkg ?: return null
        return listOf("market://details?id=$pkg", "https://play.google.com/store/apps/details?id=$pkg")
    }

    /** A probe link for "can this phone open it" (the same scheme · package as the real one). */
    fun probeFor(app: App, appId: String): String = linkFor(app, "a", appId)
}
