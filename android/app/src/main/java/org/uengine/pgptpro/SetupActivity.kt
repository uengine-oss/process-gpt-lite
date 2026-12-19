package org.uengine.pgptpro

import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.content.res.Configuration
import android.view.Gravity
import android.widget.FrameLayout
import android.os.Bundle
import android.text.InputType
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import org.uengine.pgptpro.awareness.AwarenessService
import org.uengine.pgptpro.awareness.AwarenessSetup
import org.uengine.pgptpro.awareness.AwarenessStore
import org.uengine.pgptpro.awareness.ModelStore
import org.uengine.pgptpro.awareness.SpeechQueue
import java.net.HttpURLConnection
import java.net.URL
import java.util.Base64
import kotlin.concurrent.thread

/**
 * Settings — the desktop app's way (desktop/src/pages/setup.html · server.js): which Lite server, typed as a company name alone,
 * a whole address or one copied from the address bar; checked at /api/config before it is saved (a typo shows here, not as a blank
 * page); servers used before; the basic-auth pair of a server published behind one. Signing in happens on the server's own page.
 * It looks like Lite's sign-in screen (SetupLook — the sky, the wordmark, round fields and a round button), its colours set for the light
 * and the dark phone alike. The first time (no server yet) that is all it shows: the strong alarm is explained after notifications are
 * allowed (MainActivity) and here, when the screen is opened again from the app (「서버 · 알람 설정」).
 * Below it, the strong alarm (강력 알람): what the phone must allow for it, the snooze time, and a test alarm. Then 상시 상황인식
 * (always-on awareness): on · off (the first time with what it does and the person's consent), what the phone must allow, when it
 * transcribes, how the models come, the clues judged here and the lines heard (this phone only) with 「지우기」.
 */
class SetupActivity : AppCompatActivity() {
    companion object {
        const val EXTRA_ALARM = "alarm"
        const val EXTRA_AWARENESS = "awareness"
        /** from the 「다시 켜기」 notification (after a restart of the phone): start the listening again at once */
        const val EXTRA_AWARENESS_RESUME = "awareness_resume"
    }

    private lateinit var prefs: Prefs
    private lateinit var url: EditText
    private lateinit var user: EditText
    private lateinit var pass: EditText
    private lateinit var gate: LinearLayout
    private lateinit var status: TextView
    private lateinit var needs: LinearLayout
    private lateinit var snoozeRow: LinearLayout
    private lateinit var alarmSection: View
    private lateinit var aw: AwarenessStore
    private lateinit var awToggle: Button
    private lateinit var awState: TextView
    private lateinit var awNeeds: LinearLayout
    private lateinit var awWhen: LinearLayout
    private lateinit var awNet: LinearLayout
    private lateinit var awModels: TextView
    private lateinit var awClues: LinearLayout
    private lateinit var awLines: LinearLayout
    private val tick = Handler(Looper.getMainLooper())
    private val redraw = object : Runnable { override fun run() { drawAwareness(); tick.postDelayed(this, 2000) } }
    // the microphone (and Android 13+ notifications) asked right after the consent; granted → the listening starts
    private val askMic = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { granted ->
        if (granted[Manifest.permission.RECORD_AUDIO] == true || hasMic()) startAwareness() else {
            aw.on = false; android.widget.Toast.makeText(this, R.string.aw_need_mic, android.widget.Toast.LENGTH_LONG).show(); drawAwareness()
        }
    }
    private var dp = 1f
    private fun px(v: Int) = (v * dp).toInt()

    private lateinit var look: SetupLook
    private val ink get() = look.ink
    private val soft get() = look.soft
    private val faint get() = look.faint
    private val red get() = look.attention

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        dp = resources.displayMetrics.density
        look = SetupLook.of((resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES)
        // the first time: the server alone, like Lite's sign-in screen; opened again from the app: the alarm and 상시 상황인식 below
        val firstRun = prefs.serverUrl.isEmpty()

        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(px(24), px(40), px(24), px(32)) }
        col.addView(wordmark().apply { tag = "setup-wordmark" })
        col.addView(text(getString(R.string.setup_title), 22f, ink, bold = true).apply { gravity = Gravity.CENTER; setPadding(0, px(26), 0, 0) })
        col.addView(text(getString(R.string.setup_intro), 15f, soft).apply { gravity = Gravity.CENTER; setLineSpacing(0f, 1.25f); setPadding(0, px(8), 0, px(18)) })

        url = field(getString(R.string.setup_company_ph), prefs.serverUrl, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI).apply { tag = "server-url"; id = R.id.server_url }
        col.addView(url)
        col.addView(text(getString(R.string.setup_company_hint), 13f, faint).apply { gravity = Gravity.CENTER; setPadding(px(4), px(10), px(4), 0) })

        val recent = prefs.recent.filter { it != prefs.serverUrl }
        if (recent.isNotEmpty()) {
            col.addView(text(getString(R.string.setup_recent), 13f, faint).apply { setPadding(0, px(14), 0, px(4)) })
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            for (r in recent) row.addView(pill(r.removePrefix("https://").removePrefix("http://")) { url.setText(r) })
            col.addView(HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; addView(row) })
        }

        // the basic-auth pair: folded away unless one is kept (most servers have none)
        gate = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; visibility = if (prefs.authUser.isNotEmpty()) View.VISIBLE else View.GONE }
        col.addView(text("▸ " + getString(R.string.setup_auth_hint), 13f, faint).apply {
            gravity = Gravity.CENTER; setPadding(0, px(16), 0, px(4)); setOnClickListener { gate.visibility = if (gate.visibility == View.VISIBLE) View.GONE else View.VISIBLE }
        })
        user = field(getString(R.string.setup_user), prefs.authUser, InputType.TYPE_CLASS_TEXT).apply { id = R.id.auth_user }
        pass = field(getString(R.string.setup_pass), prefs.authPass, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD).apply { id = R.id.auth_pass }
        gate.addView(user); gate.addView(pass)
        col.addView(gate)

        status = text("", 14f, soft).apply { gravity = Gravity.CENTER; setPadding(0, px(12), 0, 0); tag = "setup-status" }
        col.addView(status)
        col.addView(primary(getString(R.string.setup_connect)) { check() }.apply { tag = "setup-connect" })
        if (!firstRun) col.addView(ghost(getString(R.string.setup_cancel)) { finish() })
        col.addView(text(getString(R.string.setup_foot), 13f, faint).apply { gravity = Gravity.CENTER; setPadding(0, px(14), 0, 0) })

        // ---- strong alarm ----
        val alarm = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, px(36), 0, 0) }
        alarmSection = alarm
        alarm.addView(text(getString(R.string.alarm_section), 21f, ink, bold = true))
        alarm.addView(text(getString(R.string.alarm_section_lead), 15f, soft).apply { setPadding(0, px(8), 0, px(6)) })
        needs = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        alarm.addView(needs)
        alarm.addView(text(getString(R.string.alarm_snooze_label), 14f, soft).apply { setPadding(0, px(16), 0, px(4)) })
        snoozeRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        alarm.addView(snoozeRow)
        alarm.addView(primary(getString(R.string.alarm_test)) { testAlarm() }.apply { tag = "alarm-test" })
        alarm.addView(text(getString(R.string.alarm_test_hint), 13f, faint).apply { setPadding(0, px(8), 0, 0) })
        if (!firstRun) col.addView(alarm)

        // ---- 알림 등급 (change notification-urgency-levels): what this phone does with each level — the person's own choice ----
        val levels = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, px(36), 0, 0); tag = "levels-section" }
        levels.addView(text(getString(R.string.levels_section), 21f, ink, bold = true))
        levels.addView(text(getString(R.string.levels_lead), 15f, soft).apply { setPadding(0, px(8), 0, px(6)) })
        levelRows = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        levels.addView(levelRows)
        // (like the strong alarm's and always-on awareness's sections: settings only — the first run shows the server alone, change
        // android-server-select-screen)
        if (!firstRun) col.addView(levels)

        // ---- 상시 상황인식 (always-on awareness) ----
        aw = AwarenessStore(this)
        val awareness = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, px(36), 0, 0); tag = "aw-section" }
        awareness.addView(text(getString(R.string.aw_section), 21f, ink, bold = true))
        awareness.addView(text(getString(R.string.aw_section_lead), 15f, soft).apply { setPadding(0, px(8), 0, px(6)) })
        awToggle = primary(getString(R.string.aw_turn_on)) { toggleAwareness() }.apply { tag = "aw-toggle" }
        awareness.addView(awToggle)
        awState = text("", 14f, soft).apply { setPadding(0, px(10), 0, 0); tag = "aw-state" }
        awareness.addView(awState)
        awNeeds = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        awareness.addView(awNeeds)
        awareness.addView(text(getString(R.string.aw_when_label), 14f, soft).apply { setPadding(0, px(16), 0, px(4)) })
        awWhen = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        awareness.addView(awWhen)
        awareness.addView(text(getString(R.string.aw_net_label), 14f, soft).apply { setPadding(0, px(14), 0, px(4)) })
        awNet = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        awareness.addView(awNet)
        awModels = text("", 13f, faint).apply { setPadding(0, px(12), 0, 0); tag = "aw-models" }
        awareness.addView(awModels)
        awareness.addView(text(getString(R.string.aw_clues_label), 14f, soft).apply { setPadding(0, px(18), 0, px(2)) })
        awClues = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; tag = "aw-clues" }
        awareness.addView(awClues)
        awareness.addView(text(getString(R.string.aw_lines_label), 14f, soft).apply { setPadding(0, px(18), 0, px(2)) })
        awLines = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; tag = "aw-lines" }
        awareness.addView(awLines)
        awareness.addView(ghost(getString(R.string.aw_forget)) { aw.forgetHeard(); drawAwareness() }.apply { tag = "aw-forget" })
        awareness.addView(text(getString(R.string.aw_privacy), 13f, faint).apply { setPadding(0, px(8), 0, 0) })
        if (!firstRun) col.addView(awareness)

        // as wide as the sign-in screen's column (380 dp), in the middle of a tablet or a phone on its side; the sky behind it all
        col.layoutParams = FrameLayout.LayoutParams(minOf(resources.displayMetrics.widthPixels, px(428)), FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER_HORIZONTAL)
        val holder = FrameLayout(this).apply { addView(col) }
        val scroll = ScrollView(this).apply {
            isFillViewport = true
            background = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, look.sky)
            addView(holder, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
        }
        // the first screen sits in the middle when it fits (as the sign-in screen does), from the top when it does not
        if (firstRun) { holder.minimumHeight = resources.displayMetrics.heightPixels; (col.layoutParams as FrameLayout.LayoutParams).gravity = Gravity.CENTER }
        window.statusBarColor = look.statusBar
        window.navigationBarColor = look.sky.last()
        setContentView(scroll)
        if (intent.getBooleanExtra(EXTRA_ALARM, false)) scroll.post { scroll.scrollTo(0, alarm.top) }
        if (intent.getBooleanExtra(EXTRA_AWARENESS, false)) scroll.post { scroll.scrollTo(0, awareness.top) }
        // the 「다시 켜기」 notification: this screen is in front now, so the microphone may start
        if (intent.getBooleanExtra(EXTRA_AWARENESS_RESUME, false) && aw.on && hasMic()) AwarenessService.start(this)
    }

    override fun onResume() { super.onResume(); drawNeeds(); drawSnooze(); drawLevels(); tick.post(redraw) }

    private lateinit var levelRows: LinearLayout
    /** 아주 긴급 · 보통 · 참고 — two choices each (NoticeStore) */
    private fun drawLevels() {
        if (!::levelRows.isInitialized) return
        levelRows.removeAllViews()
        val store = NoticeStore(this)
        val s = store.settings
        fun row(label: Int, hint: Int, a: Int, b: Int, onA: Boolean, tagName: String, set: (Boolean) -> NoticePolicy.Settings) {
            levelRows.addView(text(getString(label), 16f, ink, bold = true).apply { setPadding(0, px(14), 0, 0) })
            levelRows.addView(text(getString(hint), 13f, faint).apply { setPadding(0, px(2), 0, px(6)) })
            val r = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; tag = tagName }
            r.addView(pill(getString(a), on = onA) { store.settings = set(true); drawLevels() })
            r.addView(pill(getString(b), on = !onA) { store.settings = set(false); drawLevels() })
            levelRows.addView(r)
        }
        row(R.string.level_urgent, R.string.level_urgent_hint, R.string.level_urgent_ring, R.string.level_urgent_notify, s.urgentThroughDnd, "level-urgent") { s.copy(urgentThroughDnd = it) }
        row(R.string.level_clue, R.string.level_clue_hint, R.string.level_clue_ring, R.string.level_clue_notify, s.clueRings, "level-clue") { s.copy(clueRings = it) }
        row(R.string.level_normal, R.string.level_normal_hint, R.string.level_normal_sound, R.string.level_normal_silent, s.normalSound, "level-normal") { s.copy(normalSound = it) }
        row(R.string.level_info, R.string.level_info_hint, R.string.level_info_list, R.string.level_info_quiet, !s.infoQuiet, "level-info") { s.copy(infoQuiet = !it) }
    }
    override fun onPause() { super.onPause(); tick.removeCallbacks(redraw) }

    // ---- 상시 상황인식 ----
    private fun hasMic() = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    private fun toggleAwareness() {
        if (aw.on) { AwarenessService.stop(this); aw.on = false; drawAwareness(); return }
        if (!AwarenessSetup.needs(this).first { it.key == "device" }.ok) {
            android.widget.Toast.makeText(this, R.string.aw_state_unsupported, android.widget.Toast.LENGTH_LONG).show(); return
        }
        if (aw.consented) { askAndStart(); return }
        // the first time: what it does, what stays on the phone, and the law — the person agrees before anything is heard
        AlertDialog.Builder(this)
            .setTitle(R.string.aw_consent_title)
            .setMessage(R.string.aw_consent_text)
            .setPositiveButton(R.string.aw_consent_ok) { _, _ -> aw.consented = true; askAndStart() }
            .setNegativeButton(R.string.setup_cancel, null)
            .show()
    }

    private fun askAndStart() {
        val need = mutableListOf<String>()
        if (!hasMic()) need.add(Manifest.permission.RECORD_AUDIO)
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) need.add(Manifest.permission.POST_NOTIFICATIONS)
        if (need.isEmpty()) startAwareness() else askMic.launch(need.toTypedArray())
    }

    private fun startAwareness() {
        aw.on = true
        aw.status("starting")
        AwarenessService.start(this)
        drawAwareness()
    }

    private fun drawAwareness() {
        if (!::aw.isInitialized) return
        awToggle.text = getString(if (aw.on) R.string.aw_turn_off else R.string.aw_turn_on)
        val st = aw.status()
        val today = aw.today()
        awState.text = if (!aw.on) getString(R.string.aw_state_off) else listOf(
            if (st.state == "listening") getString(R.string.aw_listening) else st.detail.ifEmpty { getString(R.string.aw_state_starting) },
            getString(R.string.aw_today, today.optInt("speech"), today.optInt("transcribed"), today.optInt("clues")),
        ).joinToString("\n")
        awNeeds.removeAllViews()
        val label = mapOf("device" to R.string.aw_need_device, "mic" to R.string.aw_need_mic_row, "notifications" to R.string.need_notifications, "battery" to R.string.need_battery)
        for (n in AwarenessSetup.needs(this)) {
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, px(10), 0, 0); gravity = android.view.Gravity.CENTER_VERTICAL }
            val optional = n.key == "battery"
            row.addView(text((if (n.ok) "✓  " else if (optional) "·  " else "!  ") + getString(label[n.key]!!), 15f, if (n.ok) ink else if (optional) soft else red).apply {
                layoutParams = LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f); tag = "aw-need-${n.key}"
            })
            if (n.key != "device" && (!n.ok || n.key == "battery")) row.addView(pill(getString(if (n.ok) R.string.need_open else R.string.need_turn_on)) {
                try { startActivity(AwarenessSetup.settingsIntent(this, n.key)) } catch (e: Exception) { startActivity(AwarenessSetup.settingsIntent(this, "mic")) }
            })
            awNeeds.addView(row)
        }
        awWhen.removeAllViews()
        awWhen.addView(pill(getString(R.string.aw_when_now), on = !aw.chargeOnly) { aw.chargeOnly = false; kickAwareness() })
        awWhen.addView(pill(getString(R.string.aw_when_charging), on = aw.chargeOnly) { aw.chargeOnly = true; kickAwareness() })
        awNet.removeAllViews()
        awNet.addView(pill(getString(R.string.aw_net_wifi), on = !aw.mobileData) { aw.mobileData = false; kickAwareness() })
        awNet.addView(pill(getString(R.string.aw_net_mobile), on = aw.mobileData) { aw.mobileData = true; kickAwareness() })
        val rules = aw.rules()
        val ms = ModelStore(this)
        val ram = ms.ramGb()
        fun line(label: Int, m: org.uengine.pgptpro.awareness.AwarenessRules.Model?) = if (m == null) "" else
            getString(label, m.id, m.bytes / 1_000_000, getString(if (ms.ready(m)) R.string.aw_model_ready else R.string.aw_model_missing))
        awModels.text = listOf(line(R.string.aw_model_stt, rules.pick(rules.stt, ram)), line(R.string.aw_model_llm, rules.pick(rules.llm, ram)),
            getString(R.string.aw_queue, SpeechQueue(this).size()), getString(R.string.aw_skill, rules.version)).filter { it.isNotEmpty() }.joinToString("\n")
        awClues.removeAllViews()
        val fmt = java.text.SimpleDateFormat("M/d HH:mm", java.util.Locale.getDefault())
        val clues = aw.recentClues()
        if (clues.isEmpty()) awClues.addView(text(getString(R.string.aw_none), 14f, faint).apply { setPadding(0, px(6), 0, 0) })
        for (c in clues) awClues.addView(text("${fmt.format(java.util.Date(c.optLong("madeAt")))} · ${c.optString("situation")} — ${c.optString("summary")} " +
            "(${getString(when { c.optString("state") == "sent" -> R.string.aw_clue_sent; c.optString("server") != prefs.serverUrl -> R.string.aw_clue_other_server; else -> R.string.aw_clue_waiting })})", 14f, ink).apply { setPadding(0, px(6), 0, 0); tag = "aw-clue" })
        awLines.removeAllViews()
        val lines = aw.lines().takeLast(5).reversed()
        if (lines.isEmpty()) awLines.addView(text(getString(R.string.aw_none), 14f, faint).apply { setPadding(0, px(6), 0, 0) })
        for (l in lines) awLines.addView(text("${fmt.format(java.util.Date(l.optLong("at")))} · ${l.optString("text")}", 14f, soft).apply { setPadding(0, px(6), 0, 0); tag = "aw-line" })
    }

    private fun kickAwareness() { AwarenessService.instance?.kick(); drawAwareness() }

    private fun drawNeeds() {
        needs.removeAllViews()
        val label = mapOf("notifications" to R.string.need_notifications, "fullScreen" to R.string.need_full_screen,
            "exactAlarm" to R.string.need_exact, "battery" to R.string.need_battery)
        for (n in AlarmSetup.needs(this)) {
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, px(10), 0, 0); gravity = android.view.Gravity.CENTER_VERTICAL }
            // the battery limit is a recommendation, not a need: not shown as a fault
            val optional = n.key == "battery"
            row.addView(text((if (n.ok) "✓  " else if (optional) "·  " else "!  ") + getString(label[n.key]!!), 15f, if (n.ok) ink else if (optional) soft else red).apply {
                layoutParams = LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f); tag = "need-${n.key}"
            })
            if (!n.ok || n.key == "battery") row.addView(pill(getString(if (n.ok) R.string.need_open else R.string.need_turn_on)) {
                try { startActivity(AlarmSetup.settingsIntent(this, n.key)) } catch (e: Exception) {
                    startActivity(AlarmSetup.settingsIntent(this, "battery"))
                }
            })
            needs.addView(row)
        }
    }

    private fun drawSnooze() {
        snoozeRow.removeAllViews()
        val store = AlarmStore(this)
        for (m in AlarmPolicy.SNOOZE_CHOICES) snoozeRow.addView(pill(getString(R.string.alarm_minutes, m), on = store.snoozeMinutes == m) {
            store.snoozeMinutes = m; drawSnooze()
        })
    }

    /** A test alarm in 5 seconds — time to lock the phone and see it come over the lock screen. */
    private fun testAlarm() {
        val a = Alarm("${AlarmStore.LOCAL}test-${System.currentTimeMillis()}", getString(R.string.alarm_test_title), getString(R.string.alarm_test_text), "", Alarm.STRONG)
        val at = System.currentTimeMillis() + 5000
        AlarmStore(this).put(a, at)
        AlarmService.scheduleWake(this, a.id, at)
        status.setTextColor(soft); status.text = ""
        android.widget.Toast.makeText(this, R.string.alarm_test_soon, android.widget.Toast.LENGTH_SHORT).show()
    }

    /** Reach the server's /api/config once before saving (ServerAddress.check — the desktop app's check). */
    private fun check() {
        val raw = url.text.toString()
        if (raw.isBlank()) { status.setTextColor(red); status.text = getString(R.string.setup_need_url); return }
        status.setTextColor(soft); status.text = getString(R.string.setup_checking)
        val u = user.text.toString().trim(); val p = pass.text.toString()
        thread {
            val r = ServerAddress.check(raw) { address -> probe(address, u, p) }
            runOnUiThread {
                val server = r.server
                if (server != null) {
                    prefs.serverUrl = server; prefs.authUser = u; prefs.authPass = p; prefs.remember(server)
                    startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_NEW_TASK))
                    finish(); return@runOnUiThread
                }
                status.setTextColor(red)
                status.text = getString(when (r.reason) {
                    ServerAddress.Reason.EMPTY -> R.string.setup_need_url
                    ServerAddress.Reason.AUTH -> R.string.setup_auth_failed
                    ServerAddress.Reason.NOT_LITE -> R.string.setup_not_lite
                    else -> R.string.setup_unreachable
                })
                if (r.reason == ServerAddress.Reason.AUTH) gate.visibility = View.VISIBLE
            }
        }
    }

    private fun probe(address: String, u: String, p: String): ServerAddress.Probe {
        // *.localhost is this device (RFC 6761): the WebView resolves it so, Java's resolver does not — such an address is checked on
        // 127.0.0.1 (a dev server reached through `adb reverse`)
        val addr = URL(address)
        val target = if (addr.host == "localhost" || addr.host.endsWith(".localhost")) URL(addr.protocol, "127.0.0.1", addr.port, addr.file) else addr
        val c = target.openConnection() as HttpURLConnection
        c.connectTimeout = 8000; c.readTimeout = 8000; c.instanceFollowRedirects = true
        c.setRequestProperty("Accept", "application/json")
        if (target.host != addr.host) c.setRequestProperty("Host", addr.authority)
        if (u.isNotEmpty()) c.setRequestProperty("Authorization", "Basic " + Base64.getEncoder().encodeToString("$u:$p".toByteArray()))
        val code = c.responseCode
        val body = if (code in 200..299) c.inputStream.bufferedReader().use { it.readText().take(64_000) } else null
        c.disconnect()
        return ServerAddress.Probe(code, body)
    }

    // ---- small views (SetupLook — the sign-in screen's: round fields with the text in the middle, a round dark button) ----
    private fun text(s: String, size: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
        text = s; textSize = size; setTextColor(color); if (bold) setTypeface(typeface, Typeface.BOLD)
    }
    /** 「process gpt」 — the sign-in screen's wordmark (a serif, 「gpt」 light and italic) */
    private fun wordmark() = TextView(this).apply {
        val word = android.text.SpannableString("process gpt")
        word.setSpan(android.text.style.ForegroundColorSpan(look.mark), 8, 11, 0)
        word.setSpan(android.text.style.StyleSpan(Typeface.ITALIC), 8, 11, 0)
        text = word; textSize = 44f; setTextColor(ink); gravity = Gravity.CENTER
        typeface = Typeface.create(Typeface.SERIF, Typeface.NORMAL); letterSpacing = -0.02f
    }
    // the text, the hint and the cursor in the look's colours — never the theme's (a dark phone's theme text is white)
    private fun field(hint: String, value: String, type: Int) = EditText(this).apply {
        this.hint = hint; setText(value); inputType = type; textSize = 16f; setSingleLine(); gravity = Gravity.CENTER
        setTextColor(look.fieldText); setHintTextColor(look.fieldHint)
        if (Build.VERSION.SDK_INT >= 29) textCursorDrawable = GradientDrawable().apply { setColor(look.fieldText); setSize(px(2), px(20)) }
        highlightColor = (look.fieldText and 0x00FFFFFF) or 0x33000000
        setPadding(px(20), px(14), px(20), px(14))
        background = GradientDrawable().apply { cornerRadius = px(24).toFloat(); setColor(look.field); setStroke(px(1), look.fieldLine) }
        layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, px(52)).apply { topMargin = px(10) }
    }
    private fun primary(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label; textSize = 16f; isAllCaps = false; setTextColor(look.buttonText); stateListAnimator = null
        background = GradientDrawable().apply { cornerRadius = px(26).toFloat(); setColor(look.button) }
        layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, px(52)).apply { topMargin = px(16) }
        setOnClickListener { onClick() }
    }
    private fun ghost(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label; textSize = 15f; isAllCaps = false; setTextColor(soft); setBackgroundColor(Color.TRANSPARENT); stateListAnimator = null
        layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = px(4) }
        setOnClickListener { onClick() }
    }
    private fun pill(label: String, on: Boolean = false, onClick: () -> Unit) = Button(this).apply {
        text = label; textSize = 14f; isAllCaps = false; minHeight = 0; minimumHeight = 0; minWidth = 0; minimumWidth = 0; stateListAnimator = null
        setPadding(px(14), px(8), px(14), px(8)); setTextColor(if (on) look.buttonText else ink)
        background = GradientDrawable().apply { cornerRadius = px(18).toFloat(); setColor(if (on) look.button else look.chip); setStroke(px(1), look.fieldLine) }
        layoutParams = LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { marginEnd = px(8) }
        setOnClickListener { onClick() }
    }
}
