package org.uengine.pgptpro.awareness

import android.Manifest
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.content.ContextCompat
import org.json.JSONObject
import org.uengine.pgptpro.AlarmSetup

/**
 * What 상시 상황인식 needs from this phone (the settings show each with a ✓ or a 「켜기」): a CPU the on-device models run on, the
 * microphone, notifications (its ongoing 「켜짐」 notification and urgent clues), and — recommended, as for the strong alarm — no battery
 * limit on the app, so Android does not end the listening.
 */
object AwarenessSetup {
    data class Need(val key: String, val ok: Boolean)

    fun needs(c: Context): List<Need> {
        val nm = c.getSystemService(NotificationManager::class.java)
        val pm = c.getSystemService(PowerManager::class.java)
        return listOf(
            Need("device", OnDevice.supported()),
            Need("mic", ContextCompat.checkSelfPermission(c, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED),
            Need("notifications", (Build.VERSION.SDK_INT < 33 ||
                ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) && nm.areNotificationsEnabled()),
            Need("battery", pm.isIgnoringBatteryOptimizations(c.packageName)),
        )
    }

    fun settingsIntent(c: Context, key: String): Intent = when (key) {
        "mic" -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${c.packageName}"))
        else -> AlarmSetup.settingsIntent(c, key)
    }

    /** for the page (window.AndroidBridge.awarenessSupport): what the phone can, what it does now (state · reason — codes; detail — the line
     *  its ongoing notification shows, e.g. the models' download), how many clues wait. The page shows it where the person looks
     *  (src/awarenessStatus.js — change awareness-discoverable) */
    fun support(c: Context): JSONObject {
        val s = AwarenessStore(c)
        val st = s.status()
        return JSONObject().put("awareness", true).put("supported", OnDevice.supported()).put("on", s.on)
            .put("state", if (s.on) st.state else "off").put("reason", st.reason).put("detail", if (s.on) st.detail else "")
            .put("pending", s.pendingCount(org.uengine.pgptpro.Prefs(c).serverUrl))
            .put("skill", s.skillVersion())
    }
}
