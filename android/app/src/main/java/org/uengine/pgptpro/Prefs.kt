package org.uengine.pgptpro

import android.content.Context

/** Which Lite server this app opens, the ones used before, and the basic-auth pair in front of it (if any). */
class Prefs(context: Context) {
    private val sp = context.getSharedPreferences("pgpt-pro", Context.MODE_PRIVATE)

    var serverUrl: String
        get() = sp.getString("server_url", "") ?: ""
        set(v) = sp.edit().putString("server_url", v).apply()

    var authUser: String
        get() = sp.getString("auth_user", "") ?: ""
        set(v) = sp.edit().putString("auth_user", v).apply()

    var authPass: String
        get() = sp.getString("auth_pass", "") ?: ""
        set(v) = sp.edit().putString("auth_pass", v).apply()

    /** Servers used before, newest first (the setup screen's 「최근」 — desktop settings.js `recent`). */
    var recent: List<String>
        get() = (sp.getString("recent", "") ?: "").split('\n').filter { it.isNotBlank() }
        set(v) = sp.edit().putString("recent", v.distinct().take(5).joinToString("\n")).apply()

    var askedNotifications: Boolean
        get() = sp.getBoolean("asked_notifications", false)
        set(v) = sp.edit().putBoolean("asked_notifications", v).apply()

    fun remember(server: String) { recent = listOf(server) + recent.filter { it != server } }
}
