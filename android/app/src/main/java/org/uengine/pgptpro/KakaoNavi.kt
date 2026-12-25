package org.uengine.pgptpro

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import com.kakao.sdk.common.KakaoSdk
import com.kakao.sdk.common.util.Utility
import com.kakao.sdk.navi.NaviClient
import com.kakao.sdk.navi.model.CoordType
import com.kakao.sdk.navi.model.Location
import com.kakao.sdk.navi.model.NaviOption

/**
 * 카카오내비 (바로 길 안내, change android-nav-direct-route): the official Kakao SDK opens it on a route — 카카오내비 Android guide
 * NaviClient.navigateIntent(Location(name, x, y), NaviOption(coordType = WGS84)). The SDK is initialised with the native app key of the
 * company whose Lite this is (handed over by the page for this press — server lib/mapKeys.js); a different company's key initialises it again,
 * and a fresh NaviClient takes it (NaviClient.instance keeps the first key it saw). Nothing keeps the key here beyond the SDK's own memory.
 * The company registers this app's package name and key hash (keyHash) with its Kakao app — Kakao checks them when 카카오내비 opens.
 */
object KakaoNavi {
    @Volatile private var keyed: String? = null

    /** "opened" | "missing" (카카오내비 is not on this phone) | "bad" (no key) */
    fun open(activity: Activity, r: NavApps.Route): String {
        val key = r.key ?: return "bad"
        synchronized(this) {
            if (keyed != key) { KakaoSdk.init(activity.applicationContext, key); keyed = key }
        }
        val client = NaviClient()
        if (!client.isKakaoNaviInstalled(activity)) return "missing"
        val i = client.navigateIntent(Location(r.name, NavApps.deg(r.lon), NavApps.deg(r.lat)), NaviOption(coordType = CoordType.WGS84))
        activity.runOnUiThread {
            try { activity.startActivity(i) } catch (e: ActivityNotFoundException) { /* went away meanwhile */ } catch (e: SecurityException) { /* refused */ }
        }
        return "opened"
    }

    /** this app's key hash as Kakao reads it (for the company to register with its Kakao app — 설정 › 시스템 설정 › 지도 키) */
    fun keyHash(ctx: Context): String = try { Utility.getKeyHash(ctx) } catch (e: Exception) { "" }
}
