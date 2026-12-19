package org.uengine.pgptpro

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject

/**
 * Opens what NavApps decided (길 안내): an explicit VIEW intent to 네이버 지도 · 카카오맵 (their package, browsable — what their URL scheme
 * docs open from a web page), or the phone's map apps for `system` (no package: the phone picks or asks). Whether an app is on this phone is
 * asked of the package manager — the manifest's <queries> names only these two packages and the geo: view (Android 11+ package visibility).
 * No new permission: no location, nothing of the person's is read.
 */
object NavLauncher {
    private fun intentFor(app: NavApps.App, link: String): Intent = Intent(Intent.ACTION_VIEW, Uri.parse(link)).apply {
        if (app.pkg != null) { setPackage(app.pkg); addCategory(Intent.CATEGORY_BROWSABLE) }
    }

    private fun can(ctx: Context, app: NavApps.App): Boolean = when (app.id) {
        // (티맵 · 카카오내비 open on a route only — whether the app is on this phone: its package, named in the manifest's <queries>)
        "tmap", "kakaonavi" -> hasPackage(ctx, app.pkg!!)
        else -> intentFor(app, NavApps.probeFor(app, ctx.packageName)).resolveActivity(ctx.packageManager) != null
    }
    private fun hasPackage(ctx: Context, pkg: String): Boolean = ctx.packageManager.getLaunchIntentForPackage(pkg) != null

    /** [{id, installed}] for each app of NavApps.ROUTE (the three of 길 안내, then 티맵 · 카카오내비), as the page's navApps() */
    fun installed(ctx: Context): String = JSONArray(NavApps.ROUTE.map { JSONObject().put("id", it.id).put("installed", can(ctx, it)) }).toString()

    // (the bridge is called on the WebView's own thread: whether it opens is known here, the opening itself is on the UI thread)
    private fun start(activity: Activity, i: Intent) = activity.runOnUiThread {
        try { activity.startActivity(i) } catch (e: ActivityNotFoundException) { /* went away meanwhile */ } catch (e: SecurityException) { /* refused */ }
    }

    /** "opened" | "missing" (not on this phone) — the page's words already checked (NavApps.check) */
    fun open(activity: Activity, ask: NavApps.Ask): String {
        val i = intentFor(ask.app, NavApps.linkFor(ask.app, ask.query, activity.packageName))
        if (i.resolveActivity(activity.packageManager) == null) return "missing"
        start(activity, i)
        return "opened"
    }

    /** 바로 길 안내: a route to the place (NavApps.checkRoute) → "opened" | "missing" (that app is not on this phone, or nothing opens the link) */
    fun openRoute(activity: Activity, r: NavApps.Route): String {
        if (r.app.id == "kakaonavi") return KakaoNavi.open(activity, r)
        val link = NavApps.routeLinkFor(r, activity.packageName) ?: return "bad"
        val i = if (r.app.id == "tmap") {
            // TMAP's app link is a web address (SK open API): opened as one, once TMAP is on this phone — it takes the browser to TMAP
            if (!hasPackage(activity, r.app.pkg!!)) return "missing"
            Intent(Intent.ACTION_VIEW, Uri.parse(link)).addCategory(Intent.CATEGORY_BROWSABLE)
        } else intentFor(r.app, link)
        if (i.resolveActivity(activity.packageManager) == null) return "missing"
        start(activity, i)
        return "opened"
    }

    /** the app's Play store page → "opened" | "missing" | "bad" (system · an id not on the list) */
    fun openStore(activity: Activity, id: String?): String {
        val links = NavApps.storeLinks(id) ?: return "bad"
        val i = links.map { Intent(Intent.ACTION_VIEW, Uri.parse(it)) }.firstOrNull { it.resolveActivity(activity.packageManager) != null } ?: return "missing"
        start(activity, i)
        return "opened"
    }
}
