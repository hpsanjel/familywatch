package com.familywatch.agent.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

data class AgentCredentials(
    val deviceId: String,
    val deviceToken: String,
    val deviceName: String,
    val serverUrl: String
)

data class UsageRecord(
    val eventId: String,
    val appName: String,
    val processName: String,
    val executableName: String,
    val startedAtIso: String,
    val endedAtIso: String,
    val durationSeconds: Int
)

data class LocationRecord(
    val eventId: String,
    val latitude: Double,
    val longitude: Double,
    val accuracyMeters: Float,
    val batteryPercent: Int?,
    val provider: String,
    val recordedAtIso: String
)

class PreferencesStore(context: Context) {
    private val prefs = context.getSharedPreferences("familywatch_agent", Context.MODE_PRIVATE)

    fun saveCredentials(creds: AgentCredentials) {
        prefs.edit()
            .putString("device_id", creds.deviceId)
            .putString("device_token", creds.deviceToken)
            .putString("device_name", creds.deviceName)
            .putString("server_url", creds.serverUrl.trimEnd('/'))
            .apply()
    }

    fun getCredentials(): AgentCredentials? {
        val id = prefs.getString("device_id", null) ?: return null
        val token = prefs.getString("device_token", null) ?: return null
        val name = prefs.getString("device_name", "Android Device") ?: "Android Device"
        val url = prefs.getString("server_url", "") ?: ""
        if (url.isBlank()) return null
        return AgentCredentials(id, token, name, url)
    }

    fun clearCredentials() {
        prefs.edit()
            .remove("device_id")
            .remove("device_token")
            .remove("device_name")
            .remove("last_usage_cursor_ms")
            .remove("pending_usage_json")
            .remove("pending_location_json")
            .apply()
    }

    var isPaused: Boolean
        get() = prefs.getBoolean("monitoring_paused", false)
        set(value) = prefs.edit().putBoolean("monitoring_paused", value).apply()

    var shareLocationEnabled: Boolean
        get() = prefs.getBoolean("share_location_enabled", false)
        set(value) = prefs.edit().putBoolean("share_location_enabled", value).apply()

    var lastUsageCursorMs: Long
        get() = prefs.getLong("last_usage_cursor_ms", 0L)
        set(value) = prefs.edit().putLong("last_usage_cursor_ms", value).apply()

    var lastSyncMessage: String
        get() = prefs.getString("last_sync_message", "Not synced yet") ?: "Not synced yet"
        set(value) = prefs.edit().putString("last_sync_message", value).apply()

    @Synchronized
    fun enqueueUsage(records: List<UsageRecord>) {
        if (records.isEmpty()) return
        val existing = getPendingUsage().toMutableList()
        val seenIds = existing.map { it.eventId }.toHashSet()
        for (item in records) {
            if (seenIds.add(item.eventId)) existing.add(item)
        }
        val arr = JSONArray()
        for (r in existing) {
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
        prefs.edit().putString("pending_usage_json", arr.toString()).apply()
    }

    @Synchronized
    fun getPendingUsage(): List<UsageRecord> {
        val raw = prefs.getString("pending_usage_json", null) ?: return emptyList()
        val arr = runCatching { JSONArray(raw) }.getOrNull() ?: return emptyList()
        val list = mutableListOf<UsageRecord>()
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            list.add(
                UsageRecord(
                    eventId = obj.getString("eventId"),
                    appName = obj.getString("appName"),
                    processName = obj.getString("processName"),
                    executableName = obj.getString("executableName"),
                    startedAtIso = obj.getString("startedAt"),
                    endedAtIso = obj.getString("endedAt"),
                    durationSeconds = obj.getInt("durationSeconds")
                )
            )
        }
        return list
    }

    @Synchronized
    fun removeSyncedUsage(eventIds: Set<String>) {
        val remaining = getPendingUsage().filterNot { eventIds.contains(it.eventId) }
        val arr = JSONArray()
        for (r in remaining) {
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
        prefs.edit().putString("pending_usage_json", arr.toString()).apply()
    }

    @Synchronized
    fun enqueueLocation(record: LocationRecord) {
        val existing = getPendingLocations().toMutableList()
        if (existing.none { it.eventId == record.eventId }) {
            existing.add(record)
        }
        val arr = JSONArray()
        for (l in existing.takeLast(100)) {
            arr.put(
                JSONObject().apply {
                    put("eventId", l.eventId)
                    put("latitude", l.latitude)
                    put("longitude", l.longitude)
                    put("accuracyMeters", l.accuracyMeters.toDouble())
                    if (l.batteryPercent != null) put("batteryPercent", l.batteryPercent)
                    put("provider", l.provider)
                    put("recordedAt", l.recordedAtIso)
                }
            )
        }
        prefs.edit().putString("pending_location_json", arr.toString()).apply()
    }

    @Synchronized
    fun getPendingLocations(): List<LocationRecord> {
        val raw = prefs.getString("pending_location_json", null) ?: return emptyList()
        val arr = runCatching { JSONArray(raw) }.getOrNull() ?: return emptyList()
        val list = mutableListOf<LocationRecord>()
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            list.add(
                LocationRecord(
                    eventId = obj.getString("eventId"),
                    latitude = obj.getDouble("latitude"),
                    longitude = obj.getDouble("longitude"),
                    accuracyMeters = obj.optDouble("accuracyMeters", 0.0).toFloat(),
                    batteryPercent = if (obj.has("batteryPercent")) obj.getInt("batteryPercent") else null,
                    provider = obj.optString("provider", "gps"),
                    recordedAtIso = obj.getString("recordedAt")
                )
            )
        }
        return list
    }

    @Synchronized
    fun removeSyncedLocations(eventIds: Set<String>) {
        val remaining = getPendingLocations().filterNot { eventIds.contains(it.eventId) }
        val arr = JSONArray()
        for (l in remaining) {
            arr.put(
                JSONObject().apply {
                    put("eventId", l.eventId)
                    put("latitude", l.latitude)
                    put("longitude", l.longitude)
                    put("accuracyMeters", l.accuracyMeters.toDouble())
                    if (l.batteryPercent != null) put("batteryPercent", l.batteryPercent)
                    put("provider", l.provider)
                    put("recordedAt", l.recordedAtIso)
                }
            )
        }
        prefs.edit().putString("pending_location_json", arr.toString()).apply()
    }
}
