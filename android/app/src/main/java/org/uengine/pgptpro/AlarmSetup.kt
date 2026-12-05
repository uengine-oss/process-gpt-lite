package org.uengine.pgptpro

import android.Manifest
import android.app.AlarmManager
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

/**
 * What a strong alarm needs from this phone, and where each is turned on: notifications (Android 13+), the full-screen alarm
 * screen (Android 14+ may turn it off), exact wake-ups (「다시 알림」 on time through Doze), and no battery limit on the app.
 */
object AlarmSetup {
    data class Need(val key: String, val ok: Boolean)

    fun needs(c: Context): List<Need> {
        val nm = c.getSystemService(NotificationManager::class.java)
        val am = c.getSystemService(AlarmManager::class.java)
        val pm = c.getSystemService(PowerManager::class.java)
        return listOf(
            Need("notifications", (Build.VERSION.SDK_INT < 33 ||
                ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) && nm.areNotificationsEnabled()),
            Need("fullScreen", Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent()),
            Need("exactAlarm", Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()),
            Need("battery", pm.isIgnoringBatteryOptimizations(c.packageName)),
        )
    }

    fun support(c: Context): JSONObject = JSONObject().apply {
        put("strong", true)
        for (n in needs(c)) put(n.key, n.ok)
        put("snoozeMinutes", AlarmStore(c).snoozeMinutes)
    }

    /** The system screen where this need is turned on. */
    fun settingsIntent(c: Context, key: String): Intent {
        val pkg = Uri.parse("package:${c.packageName}")
        return when (key) {
            "notifications" -> Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, c.packageName)
            "fullScreen" -> if (Build.VERSION.SDK_INT >= 34) Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, pkg) else appDetails(pkg)
            "exactAlarm" -> if (Build.VERSION.SDK_INT >= 31) Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, pkg) else appDetails(pkg)
            // the app's own battery page (asking to be exempt directly is for apps Play allows it)
            else -> appDetails(pkg)
        }
    }
    private fun appDetails(pkg: Uri) = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg)
}
