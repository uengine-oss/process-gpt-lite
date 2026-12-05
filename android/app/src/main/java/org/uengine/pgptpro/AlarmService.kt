package org.uengine.pgptpro

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Log
import androidx.core.app.NotificationCompat

/**
 * Rings a strong alarm until it is answered: the alarm sound on the alarm stream (looping, not silenced by the ringer switch),
 * vibration, and a notification that opens AlarmActivity full screen over the lock screen. 「받음」 ends it; 「다시 알림」 rests it
 * for the snooze time (AlarmManager, so a sleeping phone wakes for it); a ringing nobody answers rests by itself after
 * AlarmPolicy.RING_MINUTES and rings again — until someone answers.
 */
class AlarmService : Service() {
    private var player: MediaPlayer? = null
    private var vibrator: Vibrator? = null
    private var wake: PowerManager.WakeLock? = null
    private var alarmVolumeBefore = -1
    private val main = Handler(Looper.getMainLooper())
    private val rest = Runnable { restUnanswered() }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val store = AlarmStore(this)
        when (intent?.action) {
            ACTION_RING -> Alarm.parse(intent.getStringExtra(EXTRA_ALARM))?.let { store.put(it, 0) }
            ACTION_ANSWER -> intent.getStringExtra(EXTRA_ID)?.let { id ->
                store.answer(id); cancelWake(this, id)
                // the page reports it to the server when it is next open (src/androidAlarm.js syncAcked)
                sendBroadcast(Intent(BROADCAST_ANSWERED).setPackage(packageName).putExtra(EXTRA_ID, id))
            }
            ACTION_SNOOZE -> intent.getStringExtra(EXTRA_ID)?.let { id ->
                val at = AlarmPolicy.snoozeAt(System.currentTimeMillis(), store.snoozeMinutes)
                store.rest(id, at); scheduleWake(this, id, at)
            }
            // ACTION_WAKE (AlarmReceiver): whatever is due now rings below
        }
        val now = store.ringingNow()
        if (now.isEmpty()) {
            // started as a foreground service with nothing left to ring (answered a moment ago): Android still wants startForeground
            // before it stops, or the app is ended for it — a quiet notification, gone at once
            try { startForegroundCompat(quiet()) } catch (_: Exception) { /* not started as a foreground service */ }
            stopRinging(); stopForegroundCompat(); stopSelf(); return START_NOT_STICKY
        }
        startForegroundCompat(notification(now.first().alarm, now.size))
        startRinging()
        return START_STICKY
    }

    private fun restUnanswered() {
        val store = AlarmStore(this)
        val at = AlarmPolicy.snoozeAt(System.currentTimeMillis(), store.snoozeMinutes)
        for (a in store.ringingNow()) { store.rest(a.alarm.id, at); scheduleWake(this, a.alarm.id, at) }
        stopRinging(); stopForegroundCompat(); stopSelf()
    }

    private fun startRinging() {
        if (player != null) return
        main.removeCallbacks(rest)
        main.postDelayed(rest, AlarmPolicy.RING_MS)
        wake = (getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pgpt:strong-alarm")
            .apply { acquire(AlarmPolicy.RING_MS + 60_000L) }
        val audio = getSystemService(AUDIO_SERVICE) as AudioManager
        // a strong alarm is heard: the alarm stream at least 80% while it rings, put back afterwards
        try {
            val max = audio.getStreamMaxVolume(AudioManager.STREAM_ALARM)
            val cur = audio.getStreamVolume(AudioManager.STREAM_ALARM)
            if (cur < max * 8 / 10) { alarmVolumeBefore = cur; audio.setStreamVolume(AudioManager.STREAM_ALARM, (max * 8 + 9) / 10, 0) }
        } catch (e: Exception) { Log.w(TAG, "volume: ${e.message}") }
        val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        player = try {
            MediaPlayer().apply {
                setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                setDataSource(this@AlarmService, uri)
                isLooping = true
                prepare(); start()
            }
        } catch (e: Exception) { Log.w(TAG, "sound: ${e.message}"); null }
        vibrator = if (Build.VERSION.SDK_INT >= 31) (getSystemService(VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
            else @Suppress("DEPRECATION") (getSystemService(VIBRATOR_SERVICE) as Vibrator)
        try {
            vibrator?.vibrate(VibrationEffect.createWaveform(AlarmPolicy.VIBRATION, 0),
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
        } catch (e: Exception) { Log.w(TAG, "vibrate: ${e.message}") }
        ringing = true
    }

    private fun stopRinging() {
        main.removeCallbacks(rest)
        try { player?.stop() } catch (_: Exception) {}
        player?.release(); player = null
        vibrator?.cancel(); vibrator = null
        if (alarmVolumeBefore >= 0) {
            try { (getSystemService(AUDIO_SERVICE) as AudioManager).setStreamVolume(AudioManager.STREAM_ALARM, alarmVolumeBefore, 0) } catch (_: Exception) {}
            alarmVolumeBefore = -1
        }
        wake?.let { if (it.isHeld) it.release() }; wake = null
        ringing = false
    }

    override fun onDestroy() { stopRinging(); super.onDestroy() }

    private fun notification(alarm: Alarm, count: Int): Notification {
        ensureChannel(this)
        val full = PendingIntent.getActivity(this, 1, AlarmActivity.intent(this, alarm.id), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val answer = PendingIntent.getService(this, 2, Intent(this, AlarmService::class.java).setAction(ACTION_ANSWER).putExtra(EXTRA_ID, alarm.id),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val snooze = PendingIntent.getService(this, 3, Intent(this, AlarmService::class.java).setAction(ACTION_SNOOZE).putExtra(EXTRA_ID, alarm.id),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val minutes = AlarmStore(this).snoozeMinutes
        return NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(getString(R.string.alarm_title_prefix) + alarm.title.ifEmpty { getString(R.string.app_name) })
            .setContentText(alarm.text.ifEmpty { getString(R.string.alarm_until_answered) })
            .setStyle(NotificationCompat.BigTextStyle().bigText(alarm.text.ifEmpty { getString(R.string.alarm_until_answered) }))
            .setSubText(if (count > 1) getString(R.string.alarm_more, count - 1) else null)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true).setAutoCancel(false).setOnlyAlertOnce(true)
            .setContentIntent(full)
            .setFullScreenIntent(full, true)
            .addAction(0, getString(R.string.alarm_answer), answer)
            .addAction(0, getString(R.string.alarm_snooze, minutes), snooze)
            .build().apply { flags = flags or Notification.FLAG_INSISTENT or Notification.FLAG_NO_CLEAR }
    }

    private fun quiet(): Notification {
        ensureChannel(this)
        return NotificationCompat.Builder(this, CHANNEL).setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(getString(R.string.alarm_channel)).setSilent(true).build()
    }

    private fun startForegroundCompat(n: Notification) {
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        else startForeground(NOTE_ID, n)
    }
    private fun stopForegroundCompat() { stopForeground(STOP_FOREGROUND_REMOVE) }

    companion object {
        private const val TAG = "pgpt-alarm"
        const val CHANNEL = "strong-alarm"
        const val NOTE_ID = 7301
        const val ACTION_RING = "org.uengine.pgptpro.alarm.RING"
        const val ACTION_ANSWER = "org.uengine.pgptpro.alarm.ANSWER"
        const val ACTION_SNOOZE = "org.uengine.pgptpro.alarm.SNOOZE"
        const val ACTION_WAKE = "org.uengine.pgptpro.alarm.WAKE"
        const val BROADCAST_ANSWERED = "org.uengine.pgptpro.alarm.ANSWERED"
        const val EXTRA_ALARM = "alarm"
        const val EXTRA_ID = "id"
        @Volatile var ringing = false

        fun ensureChannel(c: Context) {
            val nm = c.getSystemService(NotificationManager::class.java)
            if (nm.getNotificationChannel(CHANNEL) != null) return
            nm.createNotificationChannel(NotificationChannel(CHANNEL, c.getString(R.string.alarm_channel), NotificationManager.IMPORTANCE_HIGH).apply {
                description = c.getString(R.string.alarm_channel_desc)
                setSound(null, null) // the service plays the alarm sound itself, on the alarm stream
                enableVibration(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
                setBypassDnd(true)
            })
        }

        /**
         * Ring this alarm now. From a screen in front the service starts at once; from the background (the page in a WebView behind
         * another app) Android may refuse to start it — then an exact alarm a moment later starts it (an alarm's receiver may), or,
         * without the exact-alarm permission, the full-screen notification opens AlarmActivity, which starts it.
         * → "ring" | "answered" | "ringing" (AlarmPolicy.decide)
         */
        fun raise(c: Context, alarm: Alarm): String {
            val store = AlarmStore(c)
            val d = AlarmPolicy.decide(alarm.id, store.answered(), store.active().map { it.alarm.id }.toSet())
            if (d != "ring") return d
            store.put(alarm, 0)
            val start = Intent(c, AlarmService::class.java).setAction(ACTION_RING).putExtra(EXTRA_ALARM, alarm.toJson())
            try { c.startForegroundService(start) } catch (e: Exception) {
                Log.w(TAG, "start from background refused (${e.javaClass.simpleName}) — exact alarm / full-screen notification")
                if (!scheduleWake(c, alarm.id, System.currentTimeMillis() + 1000)) fullScreenOnly(c, alarm)
            }
            return d
        }

        /** Without the service: the notification alone, whose full-screen intent opens AlarmActivity (which starts the service). */
        private fun fullScreenOnly(c: Context, alarm: Alarm) {
            ensureChannel(c)
            val full = PendingIntent.getActivity(c, 1, AlarmActivity.intent(c, alarm.id), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val n = NotificationCompat.Builder(c, CHANNEL).setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(c.getString(R.string.alarm_title_prefix) + alarm.title).setContentText(alarm.text)
                .setCategory(NotificationCompat.CATEGORY_ALARM).setPriority(NotificationCompat.PRIORITY_MAX)
                .setFullScreenIntent(full, true).setContentIntent(full).setOngoing(true).build()
            try { c.getSystemService(NotificationManager::class.java).notify(NOTE_ID, n) } catch (e: SecurityException) { Log.w(TAG, "notify: ${e.message}") }
        }

        private fun wakeIntent(c: Context, id: String) = PendingIntent.getBroadcast(c, id.hashCode(),
            Intent(c, AlarmReceiver::class.java).setAction(ACTION_WAKE).putExtra(EXTRA_ID, id), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

        /** Wake the phone at `at` for this alarm (an alarm clock alarm — exact, through Doze). → false without the permission. */
        fun scheduleWake(c: Context, id: String, at: Long): Boolean {
            val am = c.getSystemService(AlarmManager::class.java)
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, wakeIntent(c, id)) // inexact, but it still comes
                return false
            }
            val show = PendingIntent.getActivity(c, 4, AlarmActivity.intent(c, id), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            am.setAlarmClock(AlarmManager.AlarmClockInfo(at, show), wakeIntent(c, id))
            return true
        }
        fun cancelWake(c: Context, id: String) { c.getSystemService(AlarmManager::class.java).cancel(wakeIntent(c, id)) }
    }
}
