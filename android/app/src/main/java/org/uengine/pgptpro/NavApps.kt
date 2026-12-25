package org.uengine.pgptpro

import org.json.JSONObject
import java.net.URLEncoder
import java.util.Locale

/**
 * 길 안내 (spec android-app 「앱은 정해 둔 길 안내 앱만 연다」, change android-context-app-links): the map apps this app opens for the web
 * app's 「길 안내」 (src/navLink.js — window.AndroidBridge.openNav), and the one link each is opened with — built here from the official
 * docs' shape, the page names only the app and the words:
 *   naver    — 네이버 지도, NAVER Cloud 「지도 앱 연동 URL Scheme」: nmap://search?query=<words>&appname=<this app's applicationId>
 *   kakaomap — 카카오맵, Kakao 지도 Android v2 「URL Scheme」: kakaomap://search?q=<words>
 *   system   — the phone's map apps, Android common intents 「Show a location on a map」: geo:0,0?q=<words> (the phone picks or asks)
 * The page never gives a link, an intent or a package: what it hands over is checked here (an app of this list, words of 1..100 characters)
 * and anything else is refused ("bad"). Pure — the JVM tests read it (NavAppsTest); NavLauncher opens it.
 *
 * 바로 길 안내 (change android-nav-direct-route, spec android-app 「앱은 정해 둔 길 안내 앱만 연다」): a route to a place the server found — the page
 * names the app, the place's name, its coordinates (WGS84), Kakao's place id, and for 티맵 · 카카오내비 the company's app key; the link is this
 * app's own, in each app's official shape:
 *   naver     — NAVER Cloud 「지도 앱 연동 URL Scheme」 navigation: nmap://navigation?dlat=&dlng=&dname=&appname= (from where the phone is)
 *   kakaomap  — Kakao 지도 Android 「URL Scheme」: kakaomap://place?id=<Kakao place id> (the place found; route?ep= without sp is not in the
 *               docs), kakaomap://look?p=<lat>,<lon> when there is no id
 *   system    — Android common intents: geo:0,0?q=<lat>,<lon>(<name>) (the phone's map app, a pin on the place)
 *   tmap      — TMAP API 「길안내」 app link: https://apis.openapi.sk.com/tmap/app/routes?appKey=&goalname=&goalx=<lon>&goaly=<lat>&referrer=
 *   kakaonavi — no link: the Kakao SDK (NaviClient.navigateIntent, KakaoNavi.kt) with the company's native app key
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
        val pkg = routeApp(id)?.pkg ?: return null
        return listOf("market://details?id=$pkg", "https://play.google.com/store/apps/details?id=$pkg")
    }

    /** A probe link for "can this phone open it" (the same scheme · package as the real one). */
    fun probeFor(app: App, appId: String): String = linkFor(app, "a", appId)

    // ---------- 바로 길 안내 ----------
    val TMAP = App("tmap", "com.skt.tmap.ku")
    val KAKAONAVI = App("kakaonavi", "com.locnall.KimGiSa")
    /** The apps a route opens: the three above, and 티맵 · 카카오내비 (a route only — with the company's app key). */
    val ROUTE = KNOWN + listOf(TMAP, KAKAONAVI)
    private val KEYED = setOf("tmap", "kakaonavi")
    // (a key as the vendors issue it — letters, digits and a few marks; a place id is Kakao's number)
    private val KEY_SHAPE = Regex("^[A-Za-z0-9_\\-.]{8,200}$")
    private val ID_SHAPE = Regex("^[0-9]{1,20}$")

    data class Route(val app: App, val name: String, val lat: Double, val lon: Double, val placeId: String?, val key: String?)

    fun routeApp(id: String?): App? = ROUTE.firstOrNull { it.id == id }

    /** The page's JSON {app, name, lat, lon, id?, key?} → the route to open, or null (an app not on the list, no name, a name over 100
     *  characters, coordinates that are not a place on Earth, 티맵 · 카카오내비 without a key, not JSON). A key given for another app is dropped. */
    fun checkRoute(json: String?): Route? {
        val o = try { JSONObject(json ?: return null) } catch (e: Exception) { return null }
        val app = routeApp(o.optString("app", "")) ?: return null
        val name = o.optString("name", "").replace(Regex("\\s+"), " ").trim()
        if (name.isEmpty() || name.length > MAX_QUERY) return null
        val lat = o.optDouble("lat", Double.NaN)
        val lon = o.optDouble("lon", Double.NaN)
        if (!lat.isFinite() || !lon.isFinite() || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null
        val id = o.optString("id", "").takeIf { ID_SHAPE.matches(it) }
        val key = if (app.id in KEYED) (o.optString("key", "").takeIf { KEY_SHAPE.matches(it) } ?: return null) else null
        return Route(app, name, lat, lon, id, key)
    }

    /** A coordinate as the links write it: a plain decimal, 7 places (never 1.0E-5) */
    fun deg(v: Double): String = String.format(Locale.ROOT, "%.7f", v).trimEnd('0').trimEnd('.')

    /** The one link a route is opened with (null for 카카오내비 — the SDK opens it). appId: this app's applicationId. */
    fun routeLinkFor(r: Route, appId: String): String? = when (r.app.id) {
        "naver" -> "nmap://navigation?dlat=${deg(r.lat)}&dlng=${deg(r.lon)}&dname=${enc(r.name)}&appname=${enc(appId)}"
        "kakaomap" -> if (r.placeId != null) "kakaomap://place?id=${r.placeId}" else "kakaomap://look?p=${deg(r.lat)},${deg(r.lon)}"
        "system" -> "geo:0,0?q=${deg(r.lat)},${deg(r.lon)}(${enc(r.name)})"
        "tmap" -> "https://apis.openapi.sk.com/tmap/app/routes?appKey=${enc(r.key ?: "")}&goalname=${enc(r.name)}&goalx=${deg(r.lon)}&goaly=${deg(r.lat)}&referrer=${enc(appId)}"
        else -> null
    }
}
