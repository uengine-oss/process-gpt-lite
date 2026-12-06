package org.uengine.pgptpro

import java.net.URI

/**
 * Which Lite server the app opens — the same reading of what a person types as the desktop app's
 * (desktop/src/server.js normalize · candidates · check), so a company name alone, a copied page address
 * (…/lite/chat/c/…) or a half-typed scheme lands on the same server on both. Pure: unit-tested on the JVM
 * (ServerAddressTest), the network probe is passed in.
 */
object ServerAddress {
    // the web app's own pages: an address copied from the address bar (…/lite/chat) means its base
    private val APP_ROUTES = setOf("chat", "login", "auth", "welcome", "routines", "projects", "settings", "workroom", "folders", "mining",
        "improve", "process-map", "strategy", "agentic", "backoffice", "team-activity", "context")
    private val LOCAL_HOST = Regex("^(?:localhost|(?:[a-z0-9-]+\\.)*localhost|127\\.\\d+\\.\\d+\\.\\d+|\\[::1\\]|10\\.\\d+\\.\\d+\\.\\d+|192\\.168\\.\\d+\\.\\d+|172\\.(?:1[6-9]|2\\d|3[01])\\.\\d+\\.\\d+|[a-z0-9-]+\\.local)$", RegexOption.IGNORE_CASE)
    private val SCHEME = Regex("^(https?)(?:://|:/|//|;//|:)", RegexOption.IGNORE_CASE)
    private val HOST_PORT = Regex("^([^:]*)(:\\d+)?$")
    const val COMPANY_DOMAIN = "process-gpt.io"

    fun isLocal(host: String) = LOCAL_HOST.matches(host)

    /** "acme" → "https://acme.process-gpt.io"; "acme.process-gpt.io/lite/chat" → "https://acme.process-gpt.io/lite";
     *  "localhost:18080" → "http://localhost:18080"; "" when it is not a web address. */
    fun normalize(raw: String?): String {
        var s = (raw ?: "").replace(Regex("\\s+"), "")
        var scheme = ""
        while (true) {
            val m = SCHEME.find(s) ?: break
            scheme = m.groupValues[1].lowercase()
            s = s.substring(m.value.length)
        }
        s = s.trimStart('/')
        if (s.isEmpty()) return ""
        val cut = s.indexOfFirst { it == '/' || it == '?' || it == '#' }
        val hostPortRaw = if (cut < 0) s else s.substring(0, cut)
        val rest = if (cut < 0) "" else s.substring(cut)
        val hp = HOST_PORT.find(hostPortRaw) ?: return ""
        var host = hp.groupValues[1].lowercase().trimEnd('.')
        val port = hp.groupValues[2]
        if (host.isEmpty() || host.contains('@')) return ""
        if (!isLocal(host) && !host.contains('.') && !host.startsWith("[")) host = "$host.$COMPANY_DOMAIN"
        else if (host.endsWith(".process-gpt")) host = "$host.io"
        if (host.endsWith(".$COMPANY_DOMAIN")) scheme = "https"
        val full = "${scheme.ifEmpty { if (isLocal(host)) "http" else "https" }}://$host$port$rest"
        val u = try { URI(full) } catch (e: Exception) { return "" }
        if (u.scheme != "http" && u.scheme != "https") return ""
        if (u.rawUserInfo != null || u.host.isNullOrEmpty()) return ""
        val parts = (u.path ?: "").split('/').filter { it.isNotEmpty() }
        val at = parts.indexOfFirst { it in APP_ROUTES }
        val keep = if (at < 0) parts else parts.subList(0, at)
        val origin = "${u.scheme}://${u.host}${if (u.port > 0) ":${u.port}" else ""}"
        return origin + if (keep.isEmpty()) "" else "/" + keep.joinToString("/")
    }

    /** The addresses to try: the base, and for a bare company domain also its /lite (Lite behind the ProcessGPT gateway). */
    fun candidates(raw: String?): List<String> {
        val base = normalize(raw)
        if (base.isEmpty()) return emptyList()
        val path = URI(base).path ?: ""
        return if (path.isEmpty() || path == "/") listOf(base, "$base/lite") else listOf(base)
    }

    /** /api/config of a Lite server has one of these keys (desktop server.js isLiteConfig). */
    fun isLiteConfig(body: String?): Boolean {
        val t = body?.trim() ?: return false
        if (!t.startsWith("{")) return false
        return listOf("\"demoLogin\"", "\"vault\"", "\"googleLogin\"").any { t.contains(it) }
    }

    enum class Reason { EMPTY, UNREACHABLE, AUTH, NOT_LITE }
    data class Probe(val status: Int, val body: String?)
    data class Result(val server: String? = null, val reason: Reason? = null) { val ok get() = server != null }

    /** Ask <base>/api/config of each candidate; fetch(url) → Probe, or throws when the server is not reached. */
    fun check(raw: String?, fetch: (String) -> Probe): Result {
        val list = candidates(raw)
        if (list.isEmpty()) return Result(reason = Reason.EMPTY)
        var last = Reason.UNREACHABLE
        for (base in list) {
            val r = try { fetch("$base/api/config") } catch (e: Exception) { last = Reason.UNREACHABLE; continue }
            if (r.status == 401) { last = Reason.AUTH; continue }
            if (r.status in 200..299 && isLiteConfig(r.body)) return Result(server = base)
            if (last != Reason.AUTH) last = Reason.NOT_LITE
        }
        return Result(reason = last)
    }
}
