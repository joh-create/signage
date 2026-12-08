package com.signage.player.net

import com.signage.player.BuildConfig
import com.signage.player.core.Settings
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.concurrent.TimeUnit

/** HTTP error from the backend or the media host. */
class ApiException(val status: Int, message: String) : IOException(message)

/**
 * Blocking client for the device API (call from Dispatchers.IO).
 * Contract: docs/architecture.md → "Device API".
 */
class ApiClient(private val settings: Settings) {

    data class ManifestResponse(val notModified: Boolean, val body: String?, val etag: String?)

    private val http: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build()

    private val downloadHttp: OkHttpClient = http.newBuilder()
        .readTimeout(120, TimeUnit.SECONDS)
        .build()

    private fun baseUrl() = settings.serverUrl.trimEnd('/') + "/api/v1"

    private fun newRequest(path: String, auth: Boolean = true): Request.Builder {
        val b = Request.Builder()
            .url(baseUrl() + path)
            .header("User-Agent", "SignagePlayer/${BuildConfig.VERSION_NAME}")
        if (auth) settings.deviceToken?.let { b.header("Authorization", "Bearer $it") }
        return b
    }

    private fun executeJson(request: Request): JSONObject =
        http.newCall(request).execute().use { r ->
            val text = r.body?.string().orEmpty()
            if (!r.isSuccessful) throw ApiException(r.code, errorMessage(text) ?: "HTTP ${r.code}")
            if (text.isBlank()) JSONObject() else JSONObject(text)
        }

    private fun postJson(path: String, body: JSONObject, auth: Boolean = true): JSONObject =
        executeJson(newRequest(path, auth).post(body.toString().toRequestBody(JSON)).build())

    private fun getJson(path: String): JSONObject = executeJson(newRequest(path).get().build())

    private fun errorMessage(body: String): String? =
        runCatching { JSONObject(body).getJSONObject("error").getString("message") }.getOrNull()

    // ---- Registration ----

    fun register(hardwareId: String, model: String, osVersion: String, appVersion: String): JSONObject =
        postJson(
            "/device/register",
            JSONObject()
                .put("hardwareId", hardwareId)
                .put("model", model)
                .put("osVersion", osVersion)
                .put("appVersion", appVersion),
            auth = false,
        )

    fun pollRegistration(registrationSecret: String): JSONObject =
        postJson("/device/register/poll", JSONObject().put("registrationSecret", registrationSecret), auth = false)

    // ---- Content ----

    fun manifest(etag: String?): ManifestResponse {
        val b = newRequest("/device/manifest").get()
        if (etag != null) b.header("If-None-Match", etag)
        http.newCall(b.build()).execute().use { r ->
            if (r.code == 304) return ManifestResponse(true, null, etag)
            val text = r.body?.string().orEmpty()
            if (!r.isSuccessful) throw ApiException(r.code, errorMessage(text) ?: "HTTP ${r.code}")
            return ManifestResponse(false, text, r.header("ETag"))
        }
    }

    /**
     * Downloads [url] into [dest]. Absolute URLs (S3/CloudFront presigned) are fetched without the
     * device token (an extra Authorization header breaks presigned URLs); relative URLs go to our server.
     */
    fun download(url: String, dest: File) {
        val req = if (url.startsWith("/")) {
            val b = Request.Builder().url(settings.serverUrl.trimEnd('/') + url)
            settings.deviceToken?.let { b.header("Authorization", "Bearer $it") }
            b.build()
        } else {
            Request.Builder().url(url).build()
        }
        downloadHttp.newCall(req).execute().use { r ->
            if (!r.isSuccessful) throw ApiException(r.code, "Download failed: HTTP ${r.code}")
            val body = r.body ?: throw IOException("Empty download body")
            body.byteStream().use { input ->
                FileOutputStream(dest).use { out ->
                    input.copyTo(out, 64 * 1024)
                    out.fd.sync()
                }
            }
        }
    }

    // ---- Status / commands ----

    fun heartbeat(body: JSONObject): JSONObject = postJson("/device/heartbeat", body)

    fun commands(): JSONObject = getJson("/device/commands")

    /** Tell the server the one-time admin code with this hash was used, so it issues the next one. */
    fun exitCodeUsed(hash: String) {
        postJson("/device/exit-code/used", JSONObject().put("hash", hash))
    }

    fun commandResult(id: Long, status: String, result: JSONObject?) {
        postJson(
            "/device/commands/$id/result",
            JSONObject().put("status", status).put("result", result ?: JSONObject.NULL),
        )
    }

    fun uploadPlayLogs(logs: JSONArray): Int =
        postJson("/device/play-logs", JSONObject().put("logs", logs)).optInt("accepted", logs.length())

    fun uploadScreenshot(jpeg: ByteArray) {
        executeJson(newRequest("/device/screenshot").post(jpeg.toRequestBody(JPEG)).build())
    }

    /** True when [serverUrl] answers GET /healthz with 2xx (used before moving to a new server). */
    fun isReachable(serverUrl: String): Boolean = try {
        http.newCall(Request.Builder().url(serverUrl.trimEnd('/') + "/healthz").get().build()).execute()
            .use { it.isSuccessful }
    } catch (e: IOException) {
        false
    } catch (e: IllegalArgumentException) {
        false // malformed URL
    }

    /** Like [isReachable] but returns why it failed (null = reachable): DNS, timeout, TLS or an HTTP status. */
    fun probe(serverUrl: String): String? = try {
        http.newCall(Request.Builder().url(serverUrl.trimEnd('/') + "/healthz").get().build()).execute()
            .use { if (it.isSuccessful) null else "HTTP ${it.code}" }
    } catch (e: Exception) {
        "${e.javaClass.simpleName}: ${e.message?.take(80) ?: ""}"
    }

    /** Same check, but forced through one specific network (e.g. the Wi-Fi) instead of Android's default route. */
    fun probeVia(network: android.net.Network, serverUrl: String): String? = try {
        val c = http.newBuilder()
            .socketFactory(network.socketFactory)
            .dns(object : okhttp3.Dns { override fun lookup(hostname: String): List<java.net.InetAddress> = network.getAllByName(hostname).toList() })
            .callTimeout(10, TimeUnit.SECONDS)
            .build()
        c.newCall(Request.Builder().url(serverUrl.trimEnd('/') + "/healthz").get().build()).execute()
            .use { if (it.isSuccessful) null else "HTTP ${it.code}" }
    } catch (e: Exception) {
        "${e.javaClass.simpleName}: ${e.message?.take(60) ?: ""}"
    }

    /** Drop pooled connections: after a network switch they still point at the old network and only time out. */
    fun resetConnections() {
        http.connectionPool.evictAll()
        downloadHttp.connectionPool.evictAll()
    }

    /** Returns null when no release is available (404). */
    fun appUpdate(releaseId: Long?): JSONObject? = try {
        getJson("/device/app-update" + (releaseId?.let { "?releaseId=$it" } ?: ""))
    } catch (e: ApiException) {
        if (e.status == 404) null else throw e
    }

    private companion object {
        val JSON = "application/json; charset=utf-8".toMediaType()
        val JPEG = "image/jpeg".toMediaType()
    }
}
