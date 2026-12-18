package org.uengine.pgptpro

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * The phone woke for an alarm that rested (「다시 알림」, or a ringing nobody answered), or it started again: ring what is due,
 * and set the wake-ups of the alarms still resting (a restart clears AlarmManager).
 */
class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, intent: Intent) {
        val store = AlarmStore(c)
        val now = System.currentTimeMillis()
        if (intent.action == Intent.ACTION_BOOT_COMPLETED || intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            // 상시 상황인식 that was on: Android does not let the microphone start from here — a notification asks for one tap
            org.uengine.pgptpro.awareness.AwarenessService.afterBoot(c)
            for (a in store.active().filter { it.until > now }) AlarmService.scheduleWake(c, a.alarm.id, a.until)
            if (store.ringingNow(now).isEmpty()) return
        }
        if (intent.action == AlarmService.ACTION_WAKE) {
            // the wake-up of one alarm: it is due now (an inexact wake-up may come a little early)
            intent.getStringExtra(AlarmService.EXTRA_ID)?.let { id -> store.get(id)?.let { store.rest(id, 0) } }
        }
        if (store.ringingNow(now).isEmpty()) return
        try {
            // an alarm's receiver may start a foreground service from the background
            c.startForegroundService(Intent(c, AlarmService::class.java).setAction(AlarmService.ACTION_WAKE))
        } catch (e: Exception) {
            c.startActivity(AlarmActivity.intent(c, store.ringingNow(now).first().alarm.id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }
}
