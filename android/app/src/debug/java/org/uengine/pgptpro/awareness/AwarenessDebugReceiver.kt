package org.uengine.pgptpro.awareness

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import java.io.File

/**
 * (debug builds only) `adb shell am broadcast -a org.uengine.pgptpro.awareness.FEED -n org.uengine.pgptpro/.awareness.AwarenessDebugReceiver
 * --es wav <name> [--ez realtime true]` — a 16 kHz mono WAV in the app's external files dir (adb push …/Android/data/org.uengine.pgptpro/files/) goes through
 * the same VAD → segmenter → queue → Whisper → judge path as the microphone, while the microphone pauses. The service must be on.
 */
class AwarenessDebugReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val name = i.getStringExtra("wav")?.substringAfterLast('/') ?: return
        val f = File(c.getExternalFilesDir(null), name)
        val s = AwarenessService.instance
        Log.i("pgpt-awareness", "feed $f (${f.length()} bytes) → ${if (s == null) "the service is off" else "fed"}")
        s?.feed(f, i.getBooleanExtra("realtime", false))
    }
}
