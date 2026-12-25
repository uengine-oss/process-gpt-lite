package org.uengine.pgptpro

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import org.json.JSONObject

/**
 * 알림 급함 등급 on this phone (change notification-urgency-levels): what the page hands over (window.AndroidBridge.raiseAlarm for 아주 긴급,
 * notifyNotice for 보통 · 참고 — src/androidAlarm.js) and what the phone does with it, by the person's own settings here.
 *   urgent — the strong alarm: full screen over the lock screen until 「받음」 (AlarmService). During 방해 금지 the person chooses: ring anyway
 *            (the default — an alarm) or a loud notification only
 *   normal — a notification (with or without its sound — the person's choice); none while the app is in front (Home shows it)
 *   info   — on Home's list only (the default), or a quiet notification
 * Pure, unit-tested (NoticePolicyTest).
 */
data class Notice(val id: String, val title: String, val text: String, val url: String, val level: String) {
    companion object {
        const val URGENT = "urgent"
        const val NORMAL = "normal"
        const val INFO = "info"
        private val ID = Regex("^[A-Za-z0-9_.:-]{1,80}$")
        /** a level from what was handed over (the older 'strong' is urgent); anything else → normal */
        fun levelOf(v: String?) = when (v) { "urgent", "strong" -> URGENT; "info" -> INFO; else -> NORMAL }

        /** The bridge's JSON {id, title, text, url, level} → a Notice, or null (no id, an id that is not an id) */
        fun parse(json: String?): Notice? {
            val o = try { JSONObject(json ?: return null) } catch (e: Exception) { return null }
            val id = o.optString("id", "").trim()
            if (!ID.matches(id)) return null
            fun clip(s: String, n: Int) = s.replace(Regex("\\s+"), " ").trim().take(n)
            val url = o.optString("url", "").trim()
            return Notice(id, clip(o.optString("title", ""), 120), clip(o.optString("text", ""), 400),
                if (url.startsWith("/") && !url.startsWith("//")) url.take(300) else "", levelOf(o.optString("level")))
        }
    }
}

object NoticePolicy {
    /** the person's choices for each level (NoticeStore) */
    /** clueRings: a clue the phone's own model judged urgent (상시 상황인식) rings until 「받음」 too — off by default: the model, not the person,
     *  chose it (its heads-up notification comes either way) */
    data class Settings(val urgentThroughDnd: Boolean = true, val normalSound: Boolean = true, val infoQuiet: Boolean = false, val clueRings: Boolean = false)

    /** an urgent clue of 상시 상황인식 → "alarm" (the person turned it on, and 방해 금지 allows) · "none" (its heads-up notification only) */
    fun decideClue(s: Settings, dnd: Boolean): String = if (s.clueRings && decide(Notice.URGENT, s, dnd, front = false) == "alarm") "alarm" else "none"

    /** what notifyNotice does with a notice the page handed over: a 보통 · 참고 one by decide; an 아주 긴급 one is "bad" — it goes to raiseAlarm
     *  (the page never hands one here — src/androidAlarm.js; a 상황 card is handed nowhere: the phone told it when it judged it) */
    fun decideNotice(level: String, s: Settings, front: Boolean): String =
        if (Notice.levelOf(level) == Notice.URGENT) "bad" else decide(level, s, dnd = false, front = front)

    /** what the phone does: "alarm" (ring until 「받음」) · "loud" (a notification with sound) · "quiet" (a notification without sound) ·
     *  "none" (nothing — Home's list only). dnd: 방해 금지 is on; front: the app is in front (Home shows the notice) */
    fun decide(level: String, s: Settings, dnd: Boolean, front: Boolean): String = when (Notice.levelOf(level)) {
        Notice.URGENT -> if (dnd && !s.urgentThroughDnd) "loud" else "alarm"
        Notice.INFO -> if (s.infoQuiet && !front) "quiet" else "none"
        else -> if (front) "none" else if (s.normalSound) "loud" else "quiet"
    }
}

/** The person's choices for each level, and the notices this phone already handled (a page loaded again does not notify twice). */
class NoticeStore(context: Context) {
    private val sp = context.getSharedPreferences("pgpt-notices", Context.MODE_PRIVATE)
    var settings: NoticePolicy.Settings
        get() = NoticePolicy.Settings(sp.getBoolean("urgent_dnd", true), sp.getBoolean("normal_sound", true), sp.getBoolean("info_quiet", false), sp.getBoolean("clue_rings", false))
        set(v) = sp.edit().putBoolean("urgent_dnd", v.urgentThroughDnd).putBoolean("normal_sound", v.normalSound).putBoolean("info_quiet", v.infoQuiet).putBoolean("clue_rings", v.clueRings).apply()

    private fun seen(): List<String> {
        val arr = try { JSONArray(sp.getString("seen", "[]")) } catch (e: Exception) { JSONArray() }
        return (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotEmpty() }
    }
    /** true the first time this id is handed over (then remembered — the newest 300) */
    @Synchronized fun first(id: String): Boolean {
        val s = seen()
        if (id in s) return false
        sp.edit().putString("seen", JSONArray(AlarmPolicy.capped(s + id, 300)).toString()).apply()
        return true
    }
}

/** Posting a 보통 · 참고 notice (and an urgent one that 방해 금지 holds back — raiseAlarm's 「notified」) as a notification that opens its place in the app. */
object NoticeNotifier {
    const val CHANNEL_LOUD = "notice"
    const val CHANNEL_QUIET = "notice-quiet"
    private const val TAG = "pgl-notice"

    fun ensureChannels(c: Context) {
        val nm = c.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CHANNEL_LOUD) == null) nm.createNotificationChannel(NotificationChannel(CHANNEL_LOUD, c.getString(R.string.notice_channel), NotificationManager.IMPORTANCE_HIGH).apply {
            description = c.getString(R.string.notice_channel_desc)
        })
        if (nm.getNotificationChannel(CHANNEL_QUIET) == null) nm.createNotificationChannel(NotificationChannel(CHANNEL_QUIET, c.getString(R.string.notice_quiet_channel), NotificationManager.IMPORTANCE_LOW).apply {
            description = c.getString(R.string.notice_quiet_channel_desc); setSound(null, null); enableVibration(false)
        })
    }

    /** whether 방해 금지 holds back notifications now */
    fun dndOn(c: Context): Boolean = try {
        c.getSystemService(NotificationManager::class.java).currentInterruptionFilter.let { it != NotificationManager.INTERRUPTION_FILTER_ALL && it != NotificationManager.INTERRUPTION_FILTER_UNKNOWN }
    } catch (e: Exception) { false }

    fun post(c: Context, n: Notice, loud: Boolean) {
        ensureChannels(c)
        val open = PendingIntent.getActivity(c, n.id.hashCode(), Intent(c, MainActivity::class.java).putExtra(MainActivity.EXTRA_OPEN, n.url.ifEmpty { "/chat" })
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val prefix = when (n.level) { Notice.URGENT -> c.getString(R.string.notice_prefix_urgent); Notice.INFO -> c.getString(R.string.notice_prefix_info); else -> "" }
        val b = NotificationCompat.Builder(c, if (loud) CHANNEL_LOUD else CHANNEL_QUIET).setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(prefix + n.title.ifEmpty { c.getString(R.string.app_name) }).setContentText(n.text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(n.text)).setContentIntent(open).setAutoCancel(true)
            .setPriority(if (loud) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_LOW)
        try { c.getSystemService(NotificationManager::class.java).notify(7400 + (n.id.hashCode() and 0x3ff), b.build()) } catch (e: SecurityException) { Log.w(TAG, "notify: ${e.message}") }
    }
}
