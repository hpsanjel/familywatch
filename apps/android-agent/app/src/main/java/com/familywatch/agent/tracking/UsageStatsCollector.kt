package com.familywatch.agent.tracking

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Process
import com.familywatch.agent.data.UsageRecord
import java.time.Instant
import java.time.format.DateTimeFormatter
import java.util.UUID

object UsageStatsCollector {
    fun hasUsageStatsPermission(context: Context): Boolean {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = appOps.unsafeCheckOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            Process.myUid(),
            context.packageName
        )
        return mode == AppOpsManager.MODE_ALLOWED
    }

    fun collectSince(
        context: Context,
        startMs: Long,
        endMs: Long
    ): List<UsageRecord> {
        if (!hasUsageStatsPermission(context) || endMs <= startMs) {
            return emptyList()
        }

        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val events = usm.queryEvents(startMs, endMs) ?: return emptyList()
        val pm = context.packageManager

        val activeStarts = mutableMapOf<String, Long>()
        val results = mutableListOf<UsageRecord>()
        val event = UsageEvents.Event()

        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            val pkg = event.packageName ?: continue

            @Suppress("DEPRECATION")
            val isResumed = event.eventType == UsageEvents.Event.ACTIVITY_RESUMED ||
                event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND
            @Suppress("DEPRECATION")
            val isPaused = event.eventType == UsageEvents.Event.ACTIVITY_PAUSED ||
                event.eventType == UsageEvents.Event.MOVE_TO_BACKGROUND

            if (isResumed) {
                activeStarts[pkg] = event.timeStamp
            } else if (isPaused) {
                val started = activeStarts.remove(pkg) ?: continue
                val durationSec = ((event.timeStamp - started) / 1000L).toInt()
                if (durationSec in 1..86400) {
                    val label = resolveAppLabel(pm, pkg)
                    results.add(
                        UsageRecord(
                            eventId = "and-${UUID.nameUUIDFromBytes("$pkg-$started-${event.timeStamp}".toByteArray())}",
                            appName = label,
                            processName = pkg,
                            executableName = pkg,
                            startedAtIso = DateTimeFormatter.ISO_INSTANT.format(Instant.ofEpochMilli(started)),
                            endedAtIso = DateTimeFormatter.ISO_INSTANT.format(Instant.ofEpochMilli(event.timeStamp)),
                            durationSeconds = durationSec
                        )
                    )
                }
            }
        }

        return results
    }

    private fun resolveAppLabel(pm: android.content.pm.PackageManager, packageName: String): String {
        return try {
            val info = pm.getApplicationInfo(packageName, 0)
            pm.getApplicationLabel(info).toString()
        } catch (_: Exception) {
            packageName
        }
    }
}
