package org.uengine.pgptpro

import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import java.text.DateFormat
import java.util.Date

/**
 * The strong alarm, full screen — over the lock screen, the screen turned on. Two choices: 「받음」 (stops it; the server hears it
 * through the page) and 「N분 뒤 다시」. The back button does not dismiss it: the alarm rings until it is answered.
 */
class AlarmActivity : AppCompatActivity() {
    private lateinit var title: TextView
    private lateinit var body: TextView
    private lateinit var more: TextView
    private lateinit var snooze: Button
    private var shownId: String? = null
    private val answered = object : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) { refresh() } }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
        else @Suppress("DEPRECATION") window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.statusBarColor = Color.parseColor("#B3261E")
        val dp = resources.displayMetrics.density
        fun px(v: Int) = (v * dp).toInt()

        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL
            setPadding(px(28), px(72), px(28), px(36)); setBackgroundColor(Color.parseColor("#B3261E"))
        }
        col.addView(TextView(this).apply {
            text = getString(R.string.alarm_badge); textSize = 15f; setTextColor(Color.parseColor("#FFDAD6")); letterSpacing = 0.08f
            setTypeface(typeface, Typeface.BOLD); tag = "alarm-badge"
        })
        col.addView(TextView(this).apply {
            text = DateFormat.getTimeInstance(DateFormat.SHORT).format(Date()); textSize = 64f; setTextColor(Color.WHITE)
            setTypeface(typeface, Typeface.BOLD); setPadding(0, px(12), 0, px(12))
        })
        title = TextView(this).apply { textSize = 26f; setTextColor(Color.WHITE); setTypeface(typeface, Typeface.BOLD); gravity = Gravity.CENTER; tag = "alarm-title" }
        body = TextView(this).apply { textSize = 17f; setTextColor(Color.parseColor("#FFE9E6")); gravity = Gravity.CENTER; setPadding(0, px(12), 0, 0); tag = "alarm-text" }
        more = TextView(this).apply { textSize = 14f; setTextColor(Color.parseColor("#FFDAD6")); gravity = Gravity.CENTER; setPadding(0, px(10), 0, 0) }
        col.addView(title); col.addView(body); col.addView(more)
        col.addView(LinearLayout(this).apply { layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f) })
        col.addView(Button(this).apply {
            text = getString(R.string.alarm_answer); textSize = 22f; isAllCaps = false; setTextColor(Color.parseColor("#B3261E")); tag = "alarm-answer"
            setTypeface(typeface, Typeface.BOLD)
            background = GradientDrawable().apply { cornerRadius = px(36).toFloat(); setColor(Color.WHITE) }
            layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, px(72))
            setOnClickListener { act(AlarmService.ACTION_ANSWER) }
        })
        snooze = Button(this).apply {
            textSize = 17f; isAllCaps = false; setTextColor(Color.WHITE); tag = "alarm-snooze"
            background = GradientDrawable().apply { cornerRadius = px(28).toFloat(); setColor(Color.TRANSPARENT); setStroke(px(2), Color.parseColor("#FFDAD6")) }
            layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, px(56)).apply { topMargin = px(14) }
            setOnClickListener { act(AlarmService.ACTION_SNOOZE) }
        }
        col.addView(snooze)
        col.addView(Button(this).apply {
            text = getString(R.string.alarm_open); textSize = 15f; isAllCaps = false; setTextColor(Color.WHITE); setBackgroundColor(Color.TRANSPARENT)
            layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = px(8) }
            setOnClickListener { openInApp() }
        })
        setContentView(col)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) { override fun handleOnBackPressed() { /* answer or snooze */ } })
    }

    override fun onStart() {
        super.onStart()
        ContextCompat.registerReceiver(this, answered, IntentFilter(AlarmService.BROADCAST_ANSWERED), ContextCompat.RECEIVER_NOT_EXPORTED)
        // opened by the full-screen notification while the service could not start from the background: it can start now
        val id = intent.getStringExtra(AlarmService.EXTRA_ID)
        val store = AlarmStore(this)
        if (!AlarmService.ringing && store.ringingNow().isNotEmpty()) {
            try { startForegroundService(Intent(this, AlarmService::class.java).setAction(AlarmService.ACTION_WAKE)) } catch (_: Exception) {}
        }
        shownId = id
        refresh()
    }
    override fun onStop() { super.onStop(); try { unregisterReceiver(answered) } catch (_: Exception) {} }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); setIntent(intent); shownId = intent.getStringExtra(AlarmService.EXTRA_ID); refresh() }

    /** What rings now, the one this screen was opened for first; nothing left → the screen goes. */
    private fun refresh() {
        val now = AlarmStore(this).ringingNow()
        val a = now.firstOrNull { it.alarm.id == shownId } ?: now.firstOrNull()
        if (a == null) { finish(); return }
        shownId = a.alarm.id
        title.text = a.alarm.title.ifEmpty { getString(R.string.app_name) }
        body.text = a.alarm.text.ifEmpty { getString(R.string.alarm_until_answered) }
        more.text = if (now.size > 1) getString(R.string.alarm_more, now.size - 1) else ""
        snooze.text = getString(R.string.alarm_snooze, AlarmStore(this).snoozeMinutes)
    }

    private fun act(action: String) {
        val id = shownId ?: return finish()
        startService(Intent(this, AlarmService::class.java).setAction(action).putExtra(AlarmService.EXTRA_ID, id))
        // the next alarm still ringing, if any, shows; else the screen goes
        window.decorView.postDelayed({ refresh() }, 250)
    }

    /** 「앱에서 보기」: answered, and the notice's place opens in the app (after unlocking). */
    private fun openInApp() {
        val id = shownId ?: return finish()
        val url = AlarmStore(this).get(id)?.alarm?.url.orEmpty()
        startService(Intent(this, AlarmService::class.java).setAction(AlarmService.ACTION_ANSWER).putExtra(AlarmService.EXTRA_ID, id))
        val km = getSystemService(KeyguardManager::class.java)
        val go = Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra(MainActivity.EXTRA_OPEN, url)
        if (km.isKeyguardLocked) km.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
            override fun onDismissSucceeded() { startActivity(go); finish() }
        }) else { startActivity(go); finish() }
    }

    companion object {
        fun intent(c: Context, id: String) = Intent(c, AlarmActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_NO_USER_ACTION)
            .putExtra(AlarmService.EXTRA_ID, id)
    }
}
