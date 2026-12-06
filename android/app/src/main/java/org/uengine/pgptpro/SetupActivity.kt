package org.uengine.pgptpro

import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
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
import androidx.appcompat.app.AppCompatActivity
import java.net.HttpURLConnection
import java.net.URL
import java.util.Base64
import kotlin.concurrent.thread

/**
 * Settings — the desktop app's way (desktop/src/pages/setup.html · server.js): which Lite server, typed as a company name alone,
 * a whole address or one copied from the address bar; checked at /api/config before it is saved (a typo shows here, not as a blank
 * page); servers used before; the basic-auth pair of a server published behind one. Signing in happens on the server's own page.
 * Below it, the strong alarm (강력 알람): what the phone must allow for it, the snooze time, and a test alarm.
 */
class SetupActivity : AppCompatActivity() {
    companion object { const val EXTRA_ALARM = "alarm" }

    private lateinit var prefs: Prefs
    private lateinit var url: EditText
    private lateinit var user: EditText
    private lateinit var pass: EditText
    private lateinit var gate: LinearLayout
    private lateinit var status: TextView
    private lateinit var needs: LinearLayout
    private lateinit var snoozeRow: LinearLayout
    private lateinit var alarmSection: View
    private var dp = 1f
    private fun px(v: Int) = (v * dp).toInt()

    private val ink = Color.parseColor("#1D1D1B")
    private val soft = Color.parseColor("#5C5B55")
    private val faint = Color.parseColor("#8A897F")
    private val red = Color.parseColor("#C62828")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        dp = resources.displayMetrics.density

        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(px(24), px(48), px(24), px(32)) }
        col.addView(text(getString(R.string.app_name), 15f, faint, bold = true))
        col.addView(text(getString(R.string.setup_title), 26f, ink, bold = true).apply { setPadding(0, px(6), 0, 0) })
        col.addView(text(getString(R.string.setup_intro), 15f, soft).apply { setPadding(0, px(8), 0, px(8)) })

        url = field(getString(R.string.setup_company_ph), prefs.serverUrl, InputType.TYPE_TEXT_VARIATION_URI).apply { tag = "server-url" }
        col.addView(url)
        col.addView(text(getString(R.string.setup_company_hint), 13f, faint).apply { setPadding(px(4), px(6), 0, 0) })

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
            setPadding(0, px(16), 0, 0); setOnClickListener { gate.visibility = if (gate.visibility == View.VISIBLE) View.GONE else View.VISIBLE }
        })
        user = field(getString(R.string.setup_user), prefs.authUser, InputType.TYPE_CLASS_TEXT)
        pass = field(getString(R.string.setup_pass), prefs.authPass, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        gate.addView(user); gate.addView(pass)
        col.addView(gate)

        status = text("", 14f, soft).apply { setPadding(0, px(14), 0, 0); tag = "setup-status" }
        col.addView(status)
        col.addView(primary(getString(R.string.setup_connect)) { check() }.apply { tag = "setup-connect" })
        if (prefs.serverUrl.isNotEmpty()) col.addView(ghost(getString(R.string.setup_cancel)) { finish() })
        col.addView(text(getString(R.string.setup_foot), 13f, faint).apply { setPadding(0, px(14), 0, 0) })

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
        col.addView(alarm)

        val scroll = ScrollView(this).apply { setBackgroundColor(Color.parseColor("#F4F4F1")); addView(col) }
        setContentView(scroll)
        if (intent.getBooleanExtra(EXTRA_ALARM, false)) scroll.post { scroll.scrollTo(0, alarm.top) }
    }

    override fun onResume() { super.onResume(); drawNeeds(); drawSnooze() }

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

    // ---- small views ----
    private fun text(s: String, size: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
        text = s; textSize = size; setTextColor(color); if (bold) setTypeface(typeface, Typeface.BOLD)
    }
    private fun field(hint: String, value: String, type: Int) = EditText(this).apply {
        this.hint = hint; setText(value); inputType = type; textSize = 16f; setSingleLine()
        setPadding(px(16), px(14), px(16), px(14))
        background = GradientDrawable().apply { cornerRadius = px(14).toFloat(); setColor(Color.WHITE); setStroke(px(1), Color.parseColor("#D6D6D0")) }
        layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = px(10) }
    }
    private fun primary(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label; textSize = 17f; isAllCaps = false; setTextColor(Color.WHITE)
        background = GradientDrawable().apply { cornerRadius = px(26).toFloat(); setColor(ink) }
        layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, px(52)).apply { topMargin = px(18) }
        setOnClickListener { onClick() }
    }
    private fun ghost(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label; textSize = 15f; isAllCaps = false; setTextColor(soft); setBackgroundColor(Color.TRANSPARENT)
        layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = px(4) }
        setOnClickListener { onClick() }
    }
    private fun pill(label: String, on: Boolean = false, onClick: () -> Unit) = Button(this).apply {
        text = label; textSize = 14f; isAllCaps = false; minHeight = 0; minimumHeight = 0; minWidth = 0; minimumWidth = 0
        setPadding(px(14), px(8), px(14), px(8)); setTextColor(if (on) Color.WHITE else ink)
        background = GradientDrawable().apply { cornerRadius = px(18).toFloat(); setColor(if (on) ink else Color.WHITE); setStroke(px(1), Color.parseColor("#D6D6D0")) }
        layoutParams = LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { marginEnd = px(8) }
        setOnClickListener { onClick() }
    }
}
