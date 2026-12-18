package com.familywatch.agent.service

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.BatteryManager
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.familywatch.agent.data.ApiClient
import com.familywatch.agent.data.ApiException
import com.familywatch.agent.data.LocationRecord
import com.familywatch.agent.data.PreferencesStore
import com.familywatch.agent.tracking.UsageStatsCollector
import com.familywatch.agent.ui.MainActivity
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.format.DateTimeFormatter
import java.util.UUID
import kotlin.coroutines.resume
import kotlinx.coroutines.suspendCancellableCoroutine

class FamilyMonitoringService : Service() {
    companion object {
        const val CHANNEL_ID = "familywatch_monitoring"
        const val NOTIFICATION_ID = 1001
        const val ACTION_SYNC_NOW = "com.familywatch.agent.SYNC_NOW"

        fun start(context: Context) {
            val intent = Intent(context, FamilyMonitoringService::class.java)
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, FamilyMonitoringService::class.java))
        }
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private lateinit var store: PreferencesStore

    override fun onCreate() {
        super.onCreate()
        store = PreferencesStore(applicationContext)
        createNotificationChannel()
        startForeground(NOTIFICATION_ID, buildNotification())

        scope.launch {
            while (isActive) {
                runSyncCycle()
                delay(60_000L)
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_SYNC_NOW) {
            scope.launch { runSyncCycle() }
        }
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private suspend fun runSyncCycle() {
        val creds = store.getCredentials() ?: return
        val paused = store.isPaused

        if (!paused) {
            val nowMs = System.currentTimeMillis()
            val lastCursor = store.lastUsageCursorMs.let {
                if (it <= 0L || nowMs - it > 24 * 3600_000L) nowMs - 60 * 60_000L else it
            }
            val collected = UsageStatsCollector.collectSince(applicationContext, lastCursor, nowMs)
            if (collected.isNotEmpty()) {
                store.enqueueUsage(collected)
            }
            store.lastUsageCursorMs = nowMs

            if (store.shareLocationEnabled && hasLocationPermission()) {
                captureLocation()?.let { store.enqueueLocation(it) }
            }
        }

        try {
            ApiClient.sendHeartbeat(creds, paused)

            val pendingUsage = store.getPendingUsage()
            if (pendingUsage.isNotEmpty()) {
                ApiClient.syncUsage(creds, pendingUsage.take(100))
                store.removeSyncedUsage(pendingUsage.take(100).map { it.eventId }.toSet())
            }

            val pendingLoc = store.getPendingLocations()
            if (pendingLoc.isNotEmpty()) {
                ApiClient.syncLocations(creds, pendingLoc.take(50))
                store.removeSyncedLocations(pendingLoc.take(50).map { it.eventId }.toSet())
            }

            store.lastSyncMessage = "Synced at ${java.text.DateFormat.getTimeInstance().format(java.util.Date())}"
        } catch (ex: ApiException) {
            if (ex.errorCode == "DEVICE_REVOKED") {
                store.clearCredentials()
                stopSelf()
                return
            }
            store.lastSyncMessage = "Sync error: ${ex.message}"
        } catch (ex: Exception) {
            store.lastSyncMessage = "Offline (queued locally)"
        }
    }

    private fun hasLocationPermission(): Boolean {
        val fine = ContextCompat.checkSelfPermission(
            applicationContext,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(
            applicationContext,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    private suspend fun captureLocation(): LocationRecord? {
        return try {
            val client = LocationServices.getFusedLocationProviderClient(applicationContext)
            val loc = suspendCancellableCoroutine { cont ->
                client.getCurrentLocation(Priority.PRIORITY_BALANCED_POWER_ACCURACY, null)
                    .addOnSuccessListener { result -> cont.resume(result) }
                    .addOnFailureListener { cont.resume(null) }
            } ?: return null

            val bm = getSystemService(Context.BATTERY_SERVICE) as BatteryManager
            val battery = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
                .takeIf { it in 0..100 }

            LocationRecord(
                eventId = "loc-${UUID.randomUUID()}",
                latitude = loc.latitude,
                longitude = loc.longitude,
                accuracyMeters = loc.accuracy,
                batteryPercent = battery,
                provider = "gps",
                recordedAtIso = DateTimeFormatter.ISO_INSTANT.format(Instant.now())
            )
        } catch (_: SecurityException) {
            null
        } catch (_: Exception) {
            null
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "FamilyWatch Transparent Monitoring",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Visible status indicator while FamilyWatch is paired."
            }
            val nm = getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("FamilyWatch Active")
            .setContentText("Transparently monitoring app usage & consented safety sharing")
            .setSmallIcon(android.R.drawable.ic_menu_compass)
            .setOngoing(true)
            .setContentIntent(openIntent)
            .build()
    }
}
