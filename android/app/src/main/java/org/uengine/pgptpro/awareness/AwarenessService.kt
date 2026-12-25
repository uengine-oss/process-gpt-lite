package org.uengine.pgptpro.awareness

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioRecordingConfiguration
import android.media.MediaRecorder
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.Process
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import org.uengine.pgptpro.MainActivity
import org.uengine.pgptpro.R
import org.uengine.pgptpro.SetupActivity
import java.io.File

/**
 * 상시 상황인식: a foreground service (type microphone — Android shows its own mic indicator too) with an ongoing notification that
 * says it is on and what it does, and 「끄기」. Three stages, all on this phone:
 *   capture thread — AudioRecord 16 kHz mono; a quiet block (under vad.energyFloor) skips the VAD; Silero VAD → Segmenter → every speech
 *                    segment into the SpeechQueue (files on the phone)
 *   work thread    — when the plan is LIVE: Whisper transcribes the queue oldest first (each segment deleted after), the lines go into
 *                    the Conversation, and its windows to the light LLM (Judge, the skill's criteria). A clue → AwarenessStore (pending
 *                    for the page → server) and, when urgent, a notification at once.
 *   download thread— the models the phone lacks (ModelStore), once
 * The plan (AwarenessPolicy) is read again on every block: a call or another app holding the mic, heat and the battery pause or defer the
 * work, and it comes back by itself when they are over. Killed by the system, the service is started again (START_STICKY); after a
 * restart of the phone, or when Android does not let the microphone start from the background, a notification asks for one tap.
 */
class AwarenessService : Service() {
    companion object {
        private const val TAG = "pgpt-awareness"
        const val CHANNEL_ON = "awareness"
        const val CHANNEL_CLUE = "awareness-clue"
        const val NOTE_ID = 7401
        private const val NOTE_RESUME = 7402
        private const val NOTE_CLUE = 7500
        const val ACTION_START = "org.uengine.pgptpro.awareness.START"
        const val ACTION_STOP = "org.uengine.pgptpro.awareness.STOP"
        /** a new clue waits for the page (MainActivity tells the page: pgl:awareness-clue) */
        const val BROADCAST_CLUE = "org.uengine.pgptpro.awareness.CLUE"
        private const val RATE = 16000
        private const val BLOCK = 4096 // 256 ms — eight VAD frames
        private const val IDLE_UNLOAD_MS = 90_000L

        @Volatile var instance: AwarenessService? = null

        fun start(c: Context) { ContextCompat.startForegroundService(c, Intent(c, AwarenessService::class.java).setAction(ACTION_START)) }
        fun stop(c: Context) { c.startService(Intent(c, AwarenessService::class.java).setAction(ACTION_STOP)) }

        fun ensureChannels(c: Context) {
            val nm = c.getSystemService(NotificationManager::class.java)
            if (nm.getNotificationChannel(CHANNEL_ON) == null) nm.createNotificationChannel(
                NotificationChannel(CHANNEL_ON, c.getString(R.string.aw_channel), NotificationManager.IMPORTANCE_LOW).apply {
                    description = c.getString(R.string.aw_channel_desc); setShowBadge(false)
                })
            if (nm.getNotificationChannel(CHANNEL_CLUE) == null) nm.createNotificationChannel(
                NotificationChannel(CHANNEL_CLUE, c.getString(R.string.aw_clue_channel), NotificationManager.IMPORTANCE_HIGH).apply {
                    description = c.getString(R.string.aw_clue_channel_desc)
                })
        }

        /** the phone started again (AlarmReceiver) — Android does not let the microphone start from there: one tap brings it back */
        fun afterBoot(c: Context) { if (AwarenessStore(c).on) askResume(c) }

        fun askResume(c: Context) {
            ensureChannels(c)
            val open = PendingIntent.getActivity(c, 11, Intent(c, SetupActivity::class.java).putExtra(SetupActivity.EXTRA_AWARENESS, true)
                .putExtra(SetupActivity.EXTRA_AWARENESS_RESUME, true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val n = NotificationCompat.Builder(c, CHANNEL_ON).setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentTitle(c.getString(R.string.aw_resume_title)).setContentText(c.getString(R.string.aw_resume_text))
                .setContentIntent(open).setAutoCancel(true).build()
            try { c.getSystemService(NotificationManager::class.java).notify(NOTE_RESUME, n) } catch (e: SecurityException) { Log.w(TAG, "notify: ${e.message}") }
            AwarenessStore(c).status("paused", "resume")
        }
    }

    private lateinit var store: AwarenessStore
    private lateinit var queue: SpeechQueue
    private lateinit var models: ModelStore
    @Volatile private var rules = AwarenessRules()
    @Volatile private var alive = false
    @Volatile private var feeding = false
    @Volatile private var silenced = false
    @Volatile private var power = AwarenessPolicy.Power(true, 100, false, 0)
    private var capture: Thread? = null
    private var download: Thread? = null
    private lateinit var workThread: HandlerThread
    private lateinit var work: Handler
    private val main = Handler(Looper.getMainLooper())
    private var lastNote = ""
    private var lastNoteAt = 0L
    // on the work thread only
    private var stt = 0L; private var sttId = ""
    private var llm = 0L; private var llmId = ""
    private var conversation = Conversation(90_000, 240, 1200)
    private val debuggable by lazy { (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0 }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        store = AwarenessStore(this); queue = SpeechQueue(this); models = ModelStore(this)
        if (intent?.action == ACTION_STOP) {
            store.on = false
            shutdown()
            store.status("off")
            stopForeground(STOP_FOREGROUND_REMOVE); stopSelf()
            return START_NOT_STICKY
        }
        // ACTION_START, or null: started again by the system after it ended the process (START_STICKY)
        if (!store.on || ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            try { startForegroundCompat(ongoing(getString(R.string.aw_state_off))) } catch (_: Exception) {}
            stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(); return START_NOT_STICKY
        }
        try { startForegroundCompat(ongoing(getString(R.string.aw_state_starting))) } catch (e: Exception) {
            // Android 14+: the microphone may not start from the background (a restart by the system) — one tap brings it back
            Log.w(TAG, "foreground refused: ${e.javaClass.simpleName} ${e.message}")
            askResume(this); stopSelf(); return START_NOT_STICKY
        }
        getSystemService(NotificationManager::class.java).cancel(NOTE_RESUME)
        begin()
        return START_STICKY
    }

    private fun startForegroundCompat(n: Notification) {
        if (Build.VERSION.SDK_INT >= 30) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE) else startForeground(NOTE_ID, n)
    }

    private fun begin() {
        if (alive) { kick(); return }
        alive = true
        instance = this
        rules = store.rules()
        conversation = Conversation(rules.conversationGapSec * 1000L, rules.judgeEveryChars, rules.contextChars)
        if (!OnDevice.supported()) { store.status("error", "unsupported"); note(getString(R.string.aw_state_unsupported)); return }
        watchPower()
        watchMic()
        workThread = HandlerThread("awareness-work", Process.THREAD_PRIORITY_BACKGROUND).apply { start() }
        work = Handler(workThread.looper)
        capture = Thread({ captureLoop() }, "awareness-capture").apply { start() }
        kick()
    }

    private fun shutdown() {
        if (!alive) return
        alive = false
        instance = null
        capture?.interrupt(); capture?.join(3000); capture = null
        download?.interrupt(); download = null
        if (::work.isInitialized) {
            work.removeCallbacksAndMessages(null)
            work.post { unload() }
            workThread.quitSafely(); workThread.join(5000)
        }
        try { unregisterReceiver(powerReceiver) } catch (_: Exception) {}
        if (Build.VERSION.SDK_INT >= 29) try { getSystemService(PowerManager::class.java).removeThermalStatusListener(thermal) } catch (_: Exception) {}
        try { getSystemService(AudioManager::class.java).unregisterAudioRecordingCallback(micCallback) } catch (_: Exception) {}
    }

    override fun onDestroy() { shutdown(); super.onDestroy() }

    // ---------- the plan (read on every block — what asks the system is read again once a second, the models every ten) ----------
    @Volatile private var callAt = 0L
    @Volatile private var callNow = false
    private fun inCall(): Boolean {
        val now = System.currentTimeMillis()
        if (now - callAt < 1000) return callNow
        val mode = getSystemService(AudioManager::class.java).mode
        callNow = mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_IN_COMMUNICATION || mode == AudioManager.MODE_RINGTONE ||
            (Build.VERSION.SDK_INT >= 30 && mode == AudioManager.MODE_CALL_SCREENING)
        callAt = now
        return callNow
    }
    private val ramGb by lazy { models.ramGb() }
    private fun wanted(): List<AwarenessRules.Model> = listOfNotNull(rules.pick(rules.stt, ramGb), rules.pick(rules.llm, ramGb))
    @Volatile private var readyAt = 0L
    @Volatile private var readyNow = false
    private fun modelsReady(): Boolean {
        val now = System.currentTimeMillis()
        if (now - readyAt < 10_000) return readyNow
        readyNow = wanted().let { it.size == 2 && it.all { m -> models.ready(m) } }
        readyAt = now
        return readyNow
    }
    private fun plan() = AwarenessPolicy.plan(power, rules, store.chargeOnly, inCall(), modelsReady(), Runtime.getRuntime().availableProcessors())

    // ---------- power ----------
    private val powerReceiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) { readPower(i); kick() }
    }
    @SuppressLint("NewApi")
    private val thermal = PowerManager.OnThermalStatusChangedListener { readPower(null); kick() }
    private fun readPower(battery: Intent?) {
        val b = battery?.takeIf { it.action == Intent.ACTION_BATTERY_CHANGED } ?: registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val pm = getSystemService(PowerManager::class.java)
        val level = b?.let { val l = it.getIntExtra(BatteryManager.EXTRA_LEVEL, -1); val s = it.getIntExtra(BatteryManager.EXTRA_SCALE, 100); if (l < 0) -1 else l * 100 / Math.max(1, s) } ?: -1
        val plugged = (b?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0
        power = AwarenessPolicy.Power(plugged, level, pm.isPowerSaveMode, if (Build.VERSION.SDK_INT >= 29) pm.currentThermalStatus else 0)
    }
    private fun watchPower() {
        val f = IntentFilter().apply { addAction(Intent.ACTION_BATTERY_CHANGED); addAction(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED) }
        val sticky = ContextCompat.registerReceiver(this, powerReceiver, f, ContextCompat.RECEIVER_NOT_EXPORTED)
        readPower(sticky)
        if (Build.VERSION.SDK_INT >= 29) getSystemService(PowerManager::class.java).addThermalStatusListener(thermal)
    }

    // ---------- the microphone ----------
    @Volatile private var session = -1
    private val micCallback = object : AudioManager.AudioRecordingCallback() {
        override fun onRecordingConfigChanged(configs: MutableList<AudioRecordingConfiguration>) {
            if (Build.VERSION.SDK_INT < 29) return
            // another app (a call, a recorder, the page's own dictation) took the microphone: this one hears silence until it is given back
            silenced = configs.firstOrNull { it.clientAudioSessionId == session }?.isClientSilenced ?: false
        }
    }
    private fun watchMic() { getSystemService(AudioManager::class.java).registerAudioRecordingCallback(micCallback, main) }

    @SuppressLint("MissingPermission")
    private fun openRecorder(): AudioRecord? {
        val min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        for (source in listOf(MediaRecorder.AudioSource.VOICE_RECOGNITION, MediaRecorder.AudioSource.MIC)) {
            val r = try { AudioRecord(source, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, BLOCK * 4)) } catch (e: Exception) { null }
            if (r == null || r.state != AudioRecord.STATE_INITIALIZED) { r?.release(); continue }
            try { r.startRecording() } catch (e: Exception) { r.release(); continue }
            session = r.audioSessionId
            return r
        }
        return null
    }

    private fun captureLoop() {
        Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO)
        val vadFile = models.vad(rules)
        val vad = vadFile?.let { OnDevice.vadOpen(it.path, 1) } ?: 0L
        if (vad == 0L) { store.status("error", "vad"); note(getString(R.string.aw_state_error)); return }
        val seg = Segmenter(rules.vad)
        val block = ShortArray(BLOCK)
        var rec: AudioRecord? = null
        var quiet = 0
        try {
            while (alive && !Thread.currentThread().isInterrupted) {
                val p = plan()
                if (p.mode == AwarenessPolicy.Mode.PAUSE || feeding) {
                    rec?.let { try { it.stop() } catch (_: Exception) {}; it.release() }; rec = null
                    seg.flush()?.let { enqueue(it) }
                    show(p)
                    Thread.sleep(if (feeding) 300 else 2000)
                    continue
                }
                if (rec == null) {
                    rec = openRecorder()
                    if (rec == null) { store.status("paused", "mic-busy"); show(p, mic = false); Thread.sleep(3000); continue }
                }
                val n = rec.read(block, 0, BLOCK)
                if (n <= 0) {
                    Log.w(TAG, "read $n — the recorder is opened again")
                    try { rec.release() } catch (_: Exception) {}; rec = null; Thread.sleep(1000); continue
                }
                val t0 = System.currentTimeMillis() - n * 1000L / RATE
                quiet = process(block, n, t0, seg, vad, quiet)
                show(p)
            }
        } catch (_: InterruptedException) {
        } finally {
            rec?.let { try { it.stop() } catch (_: Exception) {}; it.release() }
            seg.flush()?.let { enqueue(it) }
            OnDevice.vadClose(vad)
        }
    }

    /** one block: the loudness gate, the VAD, the segmenter → the quiet-block count */
    private fun process(block: ShortArray, n: Int, t0: Long, seg: Segmenter, vad: Long, quietBefore: Int): Int {
        var quiet = quietBefore
        val loud = Wav.rms(block, n) >= rules.vad.energyFloor
        val probs = if (loud || seg.inSpeech) OnDevice.vadProbs(vad, Wav.floats(block, n), n) else null
        if (feeding) probs?.maxOrNull()?.let { if (it > feedMax) feedMax = it }
        if (probs == null) { quiet++; if (quiet == 20) OnDevice.vadReset(vad) } else quiet = 0 // five quiet seconds: a fresh LSTM state
        var i = 0; var f = 0
        while (i + Segmenter.FRAME <= n) {
            val frame = block.copyOfRange(i, i + Segmenter.FRAME)
            seg.push(frame, probs?.getOrNull(f) ?: 0f, t0 + i * 1000L / RATE)?.let { enqueue(it) }
            i += Segmenter.FRAME; f++
        }
        return quiet
    }

    private fun enqueue(s: Segmenter.Segment) {
        val dropped = queue.put(s, rules.queueMaxMinutes)
        store.count("speech")
        if (dropped > 0) store.count("dropped", dropped)
        if (dropped < 0) { store.count("dropped"); store.status("deferred", "storage", getString(R.string.aw_storage_full_speech)); note(getString(R.string.aw_storage_full_speech)); return }
        if (debuggable) Log.d(TAG, "speech ${s.durationMs} ms at ${s.startMs} (queue ${queue.size()})")
        kick()
    }

    @Volatile private var feedMax = 0f
    /** (debug builds — AwarenessDebugReceiver) a 16 kHz WAV played into the same path as the microphone, the mic paused meanwhile;
     *  realtime: a block every 256 ms, as the microphone gives them (a demo) — otherwise as fast as it goes (a test) */
    fun feed(file: File, realtime: Boolean = false) {
        if (!debuggable || !alive) return
        Thread({
            feeding = true
            try {
                Thread.sleep(600)
                val pcm = Wav.read(file) ?: run { Log.w(TAG, "feed: not a 16 kHz WAV"); return@Thread }
                val vad = models.vad(rules)?.let { OnDevice.vadOpen(it.path, 1) } ?: 0L
                if (vad == 0L) return@Thread
                val seg = Segmenter(rules.vad)
                feedMax = 0f
                val all = pcm + ShortArray(RATE * 3)
                val base = System.currentTimeMillis()
                var q = 0
                var i = 0
                while (i + BLOCK <= all.size) {
                    if (realtime) { val wait = base + (i + BLOCK) * 1000L / RATE - System.currentTimeMillis(); if (wait > 0) Thread.sleep(wait) }
                    q = process(all.copyOfRange(i, i + BLOCK), BLOCK, base + i * 1000L / RATE, seg, vad, q)
                    i += BLOCK
                }
                seg.flush()?.let { enqueue(it) }
                OnDevice.vadClose(vad)
                Log.i(TAG, "feed: ${pcm.size * 1000L / RATE} ms fed, highest speech probability $feedMax")
            } finally { feeding = false }
        }, "awareness-feed").start()
    }

    // ---------- the work ----------
    private val drainTask = Runnable { drain() }
    private val unloadTask = Runnable { unload() }
    fun kick() { if (alive && ::work.isInitialized) { work.removeCallbacks(drainTask); work.post(drainTask) } }

    private fun drain() {
        if (!alive) return
        rules = store.rules()
        var p = plan()
        fetchModels(p)
        if (p.mode != AwarenessPolicy.Mode.LIVE) { show(p); work.postDelayed(unloadTask, IDLE_UNLOAD_MS); return }
        work.removeCallbacks(unloadTask)
        while (alive) {
            p = plan()
            if (p.mode != AwarenessPolicy.Mode.LIVE) break
            val (f, at) = queue.next() ?: break
            val pcm = Wav.read(f)
            if (pcm == null || pcm.isEmpty()) { queue.done(f); continue }
            val text = transcribe(pcm, p) ?: break
            queue.done(f)
            store.count("transcribed")
            if (text.isBlank()) continue
            if (debuggable) Log.d(TAG, "heard: $text")
            store.addLine(at, text, rules.transcriptHours)
            for (w in conversation.add(Conversation.Line(at, text))) judge(w, p)
            show(p)
        }
        if (alive && queue.size() == 0) conversation.due(System.currentTimeMillis())?.let { judge(it, plan()) }
        store.pruneLines(rules.transcriptHours)
        show(plan())
        work.postDelayed(unloadTask, IDLE_UNLOAD_MS)
        work.postDelayed(drainTask, rules.conversationGapSec * 1000L + 2000) // the conversation going quiet is judged then
    }

    private fun transcribe(pcm: ShortArray, p: AwarenessPolicy.Plan): String? {
        val m = rules.pick(rules.stt, ramGb) ?: return null
        if (stt == 0L || sttId != m.id) {
            if (stt != 0L) OnDevice.sttClose(stt)
            stt = OnDevice.sttOpen(models.file(m).path); sttId = m.id
            if (stt == 0L) { Log.w(TAG, "stt ${m.id} not loaded"); store.status("error", "stt"); return null }
        }
        val lang = rules.language.ifEmpty { java.util.Locale.getDefault().language.ifEmpty { "auto" } }
        val t = System.currentTimeMillis()
        val out = OnDevice.sttRun(stt, Wav.floats(pcm), pcm.size, lang, p.sttThreads, rules.sttWords, rules.noSpeechMax.toFloat())
        Log.i(TAG, "stt ${pcm.size * 1000L / RATE} ms in ${System.currentTimeMillis() - t} ms")
        return out?.toString(Charsets.UTF_8)?.trim() ?: ""
    }

    private fun judge(w: Conversation.Window, p: AwarenessPolicy.Plan) {
        if (!p.judge || w.lines.isEmpty()) return
        val m = rules.pick(rules.llm, ramGb) ?: return
        if (!models.ready(m)) return
        if (llm == 0L || llmId != m.id) {
            if (llm != 0L) OnDevice.llmClose(llm)
            llm = OnDevice.llmOpen(models.file(m).path, m.ctx, p.sttThreads); llmId = m.id
            if (llm == 0L) { Log.w(TAG, "llm ${m.id} not loaded"); return }
        }
        val t = System.currentTimeMillis()
        val now = System.currentTimeMillis()
        val raw = OnDevice.llmRun(llm, rules.judgePrompt, Judge.userText(w, now), Judge.GRAMMAR, rules.maxTokens, Judge.PROBE)?.toString(Charsets.UTF_8)
        var v = Judge.parse(raw)?.let { Judge.withProbe(it, OnDevice.llmProbe(llm)) }
        Log.i(TAG, "judged ${w.lines.size} lines in ${System.currentTimeMillis() - t} ms → ${v?.let { "${it.clue} ${it.urgency} ${"%.2f".format(it.confidence)}" } ?: "unreadable"}")
        if (debuggable) Log.d(TAG, "verdict: $raw")
        if (v == null || !Judge.isClue(v, rules)) return
        // a clue: what to look after in it, item by item (the second step)
        if (rules.itemsPrompt.isNotEmpty()) {
            val t2 = System.currentTimeMillis()
            val rawItems = OnDevice.llmRun(llm, rules.itemsPrompt, Judge.itemsText(w, now, v), Judge.ITEMS_GRAMMAR, rules.itemsMaxTokens, "")?.toString(Charsets.UTF_8)
            v = v.copy(items = Judge.parseItems(rawItems))
            Log.i(TAG, "items ${v.items.size} in ${System.currentTimeMillis() - t2} ms")
            if (debuggable) Log.d(TAG, "items: $rawItems")
        }
        val clue = Judge.clueJson(v, w.lines.last().at, JSONObject().put("stt", sttId).put("llm", llmId).put("skill", rules.version))
        store.addClue(clue, org.uengine.pgptpro.Prefs(this).serverUrl)
        store.count("clues")
        conversation.raisedClue(v.summary.ifEmpty { v.items.firstOrNull()?.text ?: "" })
        if (rules.notifies(v.urgency)) notifyClue(clue)
        // 아주 긴급 (change notification-urgency-levels): a clue the model judged high rings here, at once, until 「받음」 — when the person turned
        // that on (「알림 등급」 › 상황 단서, off by default: the model chose it) — the page does not hand its Home card to the alarm again
        // (src/androidAlarm.js). 방해 금지: the person's choice too (NoticePolicy.decideClue)
        if (v.urgency == "high") raiseUrgent(clue)
        sendBroadcast(Intent(BROADCAST_CLUE).setPackage(packageName))
    }

    private fun unload() {
        if (stt != 0L) { OnDevice.sttClose(stt); stt = 0L; sttId = "" }
        if (llm != 0L) { OnDevice.llmClose(llm); llm = 0L; llmId = "" }
    }

    /** the models this phone lacks, one after another on their own thread (not when the battery is nearly empty) */
    private fun fetchModels(p: AwarenessPolicy.Plan) {
        if (download?.isAlive == true || p.reason == "battery-critical") return
        val want = wanted()
        val missing = want.filter { !models.ready(it) }
        if (missing.isEmpty()) return
        if (!models.networkAllows(store.mobileData)) { store.status("deferred", "models", getString(R.string.aw_models_wait_wifi)); return }
        missing.firstOrNull { models.freeBytes() < models.needs(it) }?.let { m ->
            // no room for it: said, not tried (the speech keeps waiting — within its own limit)
            store.status("deferred", "models", getString(R.string.aw_storage_full_model, m.id, (models.needs(m) + (1L shl 29)) shr 30))
            return
        }
        download = Thread({
            models.keepOnly(want)
            for (m in missing) {
                val ok = models.download(m, { done, total ->
                    store.status("deferred", "models", getString(R.string.aw_models_downloading, m.id, (done * 100 / Math.max(1, total)).toInt()))
                    show(plan())
                }, { !alive || !models.networkAllows(store.mobileData) })
                if (!ok) { store.status("deferred", "models", getString(R.string.aw_models_failed, m.id)); break }
            }
            readyAt = 0L
            kick()
        }, "awareness-download").apply { start() }
    }

    // ---------- what the person sees ----------
    private var shown = ""
    private var shownAt = 0L
    @Synchronized private fun show(p: AwarenessPolicy.Plan, mic: Boolean = true) {
        // (asked every quarter second by the capture thread: the same line is written again only after a while)
        val key = "${p.mode}|${p.reason}|$mic|$silenced|${queue.size()}|${store.status().detail}"
        val now = System.currentTimeMillis()
        if (key == shown && now - shownAt < 15_000) return
        shown = key; shownAt = now
        val today = store.today()
        val waiting = queue.size()
        val text = when {
            !mic -> getString(R.string.aw_state_mic_busy)
            silenced && p.mode != AwarenessPolicy.Mode.PAUSE -> getString(R.string.aw_state_mic_busy)
            p.mode == AwarenessPolicy.Mode.PAUSE -> getString(when (p.reason) {
                "call" -> R.string.aw_pause_call
                "hot" -> R.string.aw_pause_hot
                else -> R.string.aw_pause_battery
            })
            p.mode == AwarenessPolicy.Mode.DEFER -> when (p.reason) {
                "models" -> store.status().detail.ifEmpty { getString(R.string.aw_models_wait) }
                "charge-only" -> getString(R.string.aw_defer_charge, waiting)
                "warm" -> getString(R.string.aw_defer_warm, waiting)
                else -> getString(R.string.aw_defer_battery, waiting)
            }
            else -> getString(R.string.aw_state_listening, today.optInt("speech"), today.optInt("clues"))
        }
        val state = when { p.mode == AwarenessPolicy.Mode.LIVE && !silenced && mic -> "listening"; p.mode == AwarenessPolicy.Mode.DEFER -> "deferred"; else -> "paused" }
        val reason = if (!mic || silenced) "mic-busy" else p.reason
        if (!(state == "deferred" && reason == "models")) store.status(state, reason, text)
        note(text)
    }

    private fun note(text: String) {
        val now = System.currentTimeMillis()
        if (text == lastNote && now - lastNoteAt < 60_000) return
        lastNote = text; lastNoteAt = now
        try { getSystemService(NotificationManager::class.java).notify(NOTE_ID, ongoing(text)) } catch (e: SecurityException) { Log.w(TAG, "notify: ${e.message}") }
    }

    private fun ongoing(text: String): Notification {
        ensureChannels(this)
        val open = PendingIntent.getActivity(this, 12, Intent(this, SetupActivity::class.java).putExtra(SetupActivity.EXTRA_AWARENESS, true),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val off = PendingIntent.getService(this, 13, Intent(this, AwarenessService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(this, CHANNEL_ON)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle(getString(R.string.aw_on_title))
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setOngoing(true).setOnlyAlertOnce(true).setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(open)
            .addAction(0, getString(R.string.aw_turn_off), off)
            .build()
    }

    private fun raiseUrgent(clue: JSONObject) {
        // (its 「받음」 stays on this phone — AlarmStore.LOCAL: no server notice has this id; the 상황 card is closed on Home)
        val a = org.uengine.pgptpro.Alarm(org.uengine.pgptpro.AlarmStore.LOCAL + "aw-" + clue.optString("id").take(64), getString(R.string.aw_clue_prefix) + clue.optString("situation").ifEmpty { getString(R.string.app_name) },
            clue.optString("summary"), "/chat", org.uengine.pgptpro.Alarm.STRONG)
        val dnd = org.uengine.pgptpro.NoticeNotifier.dndOn(this)
        if (org.uengine.pgptpro.NoticePolicy.decideClue(org.uengine.pgptpro.NoticeStore(this).settings, dnd) == "alarm")
            try { org.uengine.pgptpro.AlarmService.raise(this, a) } catch (e: Exception) { Log.w(TAG, "urgent clue: ${e.message}") }
    }

    private fun notifyClue(clue: JSONObject) {
        ensureChannels(this)
        val open = PendingIntent.getActivity(this, 14, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val title = getString(R.string.aw_clue_prefix) + clue.optString("situation").ifEmpty { getString(R.string.app_name) }
        val text = clue.optString("summary")
        val n = NotificationCompat.Builder(this, CHANNEL_CLUE).setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle(title).setContentText(text).setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setContentIntent(open).setAutoCancel(true).build()
        try { getSystemService(NotificationManager::class.java).notify(NOTE_CLUE + (clue.optString("id").hashCode() and 0x3ff), n) } catch (e: SecurityException) { Log.w(TAG, "notify: ${e.message}") }
    }
}
