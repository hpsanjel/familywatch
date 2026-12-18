package com.familywatch.agent.data

import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

class ApiException(val statusCode: Int, val errorCode: String, message: String) : Exception(message)

object ApiClient {
    private val osLabel: String
        get() = "Android ${Build.VERSION.RELEASE} (${Build.MODEL})"

    fun completePairing(
        serverUrl: String,
        code: String,
        deviceName: String
    ): AgentCredentials {
        val body = JSONObject().apply {
            put("code", code.trim())
            if (deviceName.isNotBlank()) put("deviceName", deviceName.trim())
            put("operatingSystem", osLabel)
            put("agentVersion", "1.0.0-android")
        }

        val data = postJson("${serverUrl.trimEnd('/')}/api/pairing/complete", null, body)
        return AgentCredentials(
            deviceId = data.getString("deviceId"),
            deviceToken = data.getString("deviceToken"),
            deviceName = data.getString("deviceName"),
            serverUrl = serverUrl.trimEnd('/')
        )
    }

    fun sendHeartbeat(creds: AgentCredentials, paused: Boolean) {
        val body = JSONObject().apply {
            put("operatingSystem", osLabel)
            put("agentVersion", "1.0.0-android")
            put("monitoringPaused", paused)
        }
        postJson("${creds.serverUrl}/api/agent/heartbeat", creds.deviceToken, body)
    }

    fun syncUsage(creds: AgentCredentials, records: List<UsageRecord>) {
        if (records.isEmpty()) return
        val arr = JSONArray()
        for (r in records) {
            arr.put(
                JSONObject().apply {
                    put("eventId", r.eventId)
                    put("appName", r.appName)
                    put("processName", r.processName)
                    put("executableName", r.executableName)
                    put("startedAt", r.startedAtIso)
                    put("endedAt", r.endedAtIso)
                    put("durationSeconds", r.durationSeconds)
                }
            )
        }
        val body = JSONObject().apply { put("sessions", arr) }
        postJson("${creds.serverUrl}/api/agent/usage/sync", creds.deviceToken, body)
    }

    fun syncLocations(creds: AgentCredentials, pings: List<LocationRecord>) {
        if (pings.isEmpty()) return
        val arr = JSONArray()
        for (p in pings) {
            arr.put(
                JSONObject().apply {
                    put("eventId", p.eventId)
                    put("latitude", p.latitude)
                    put("longitude", p.longitude)
                    put("accuracyMeters", p.accuracyMeters.toDouble())
                    if (p.batteryPercent != null) put("batteryPercent", p.batteryPercent)
                    put("provider", p.provider)
                    put("recordedAt", p.recordedAtIso)
                }
            )
        }
        val body = JSONObject().apply { put("pings", arr) }
        postJson("${creds.serverUrl}/api/agent/location/sync", creds.deviceToken, body)
    }

    fun unpair(creds: AgentCredentials) {
        postJson("${creds.serverUrl}/api/agent/unpair", creds.deviceToken, JSONObject())
    }

    private fun postJson(urlStr: String, bearerToken: String?, payload: JSONObject): JSONObject {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15_000
            readTimeout = 15_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            if (!bearerToken.isNullOrBlank()) {
                setRequestProperty("Authorization", "Bearer $bearerToken")
            }
        }

        try {
            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(payload.toString())
            }

            val status = conn.responseCode
            val stream = if (status in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.let { BufferedReader(InputStreamReader(it)).readText() }.orEmpty()
            val json = runCatching { JSONObject(text) }.getOrNull()

            if (status !in 200..299 || json == null || !json.optBoolean("ok", false)) {
                val errObj = json?.optJSONObject("error")
                val code = errObj?.optString("code", "HTTP_ERROR") ?: "HTTP_ERROR"
                val msg = errObj?.optString("message", "Request failed ($status)") ?: "Request failed ($status)"
                throw ApiException(status, code, msg)
            }

            return json.optJSONObject("data") ?: JSONObject()
        } finally {
            conn.disconnect()
        }
    }
}
