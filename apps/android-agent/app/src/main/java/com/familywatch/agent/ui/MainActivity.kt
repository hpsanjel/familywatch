package com.familywatch.agent.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.familywatch.agent.data.ApiClient
import com.familywatch.agent.data.PreferencesStore
import com.familywatch.agent.service.FamilyMonitoringService
import com.familywatch.agent.tracking.UsageStatsCollector
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                Surface(modifier = Modifier.fillMaxSize()) {
                    FamilyWatchScreen()
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FamilyWatchScreen() {
    val context = LocalContext.current
    val store = remember { PreferencesStore(context) }
    val scope = rememberCoroutineScope()

    var creds by remember { mutableStateOf(store.getCredentials()) }
    var serverUrl by remember { mutableStateOf("https://echildsafety.vercel.app") }
    var pairingCode by remember { mutableStateOf("") }
    var deviceName by remember { mutableStateOf("${Build.MANUFACTURER} ${Build.MODEL}") }
    var isPaused by remember { mutableStateOf(store.isPaused) }
    var shareLocation by remember { mutableStateOf(store.shareLocationEnabled) }
    var hasUsageAccess by remember { mutableStateOf(UsageStatsCollector.hasUsageStatsPermission(context)) }
    var hasLocationAccess by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) ==
                PackageManager.PERMISSION_GRANTED
        )
    }
    var statusText by remember { mutableStateOf(store.lastSyncMessage) }
    var errorText by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        hasLocationAccess = result[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            result[Manifest.permission.ACCESS_COARSE_LOCATION] == true
    }

    LaunchedEffect(creds) {
        if (creds != null) {
            FamilyMonitoringService.start(context)
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("FamilyWatch Android", fontWeight = FontWeight.Bold) }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .padding(16.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            if (errorText.isNotBlank()) {
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer)) {
                    Text(
                        text = errorText,
                        color = MaterialTheme.colorScheme.onErrorContainer,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }

            if (creds == null) {
                Card {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text("Pair Family Device", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                        Text(
                            "Enter the dashboard URL and 8-character pairing code from the Parent Dashboard.",
                            style = MaterialTheme.typography.bodySmall
                        )
                        OutlinedTextField(
                            value = serverUrl,
                            onValueChange = { serverUrl = it },
                            label = { Text("Dashboard Server URL") },
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = pairingCode,
                            onValueChange = { pairingCode = it.uppercase() },
                            label = { Text("Pairing Code (e.g. ABCD-EFGH)") },
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = deviceName,
                            onValueChange = { deviceName = it },
                            label = { Text("Device Name") },
                            modifier = Modifier.fillMaxWidth()
                        )
                        Button(
                            enabled = !busy,
                            onClick = {
                                errorText = ""
                                busy = true
                                scope.launch {
                                    try {
                                        val paired = withContext(Dispatchers.IO) {
                                            ApiClient.completePairing(serverUrl, pairingCode, deviceName)
                                        }
                                        store.saveCredentials(paired)
                                        creds = paired
                                        FamilyMonitoringService.start(context)
                                        statusText = "Paired as ${paired.deviceName}"
                                    } catch (ex: Exception) {
                                        errorText = ex.message ?: "Pairing failed"
                                    } finally {
                                        busy = false
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(if (busy) "Pairing..." else "Connect & Pair Device")
                        }
                    }
                }
            } else {
                Card {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = if (isPaused) "Status: Monitoring Paused" else "Status: Monitoring Active",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Text("Device: ${creds!!.deviceName}")
                        Text("Server: ${creds!!.serverUrl}", style = MaterialTheme.typography.bodySmall)
                        Text("Last sync: $statusText", style = MaterialTheme.typography.bodySmall)

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = {
                                context.startService(
                                    Intent(context, FamilyMonitoringService::class.java).apply {
                                        action = FamilyMonitoringService.ACTION_SYNC_NOW
                                    }
                                )
                                statusText = "Sync requested..."
                            }) {
                                Text("Sync Now")
                            }
                            OutlinedButton(onClick = {
                                isPaused = !isPaused
                                store.isPaused = isPaused
                            }) {
                                Text(if (isPaused) "Resume" else "Pause")
                            }
                        }
                    }
                }

                Card {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text("Consented Permissions", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("App Usage Access", fontWeight = FontWeight.Medium)
                                Text(
                                    if (hasUsageAccess) "Granted" else "Tap Grant to enable in Android Settings",
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                            OutlinedButton(onClick = {
                                context.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                                hasUsageAccess = UsageStatsCollector.hasUsageStatsPermission(context)
                            }) {
                                Text(if (hasUsageAccess) "Check" else "Grant")
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Share Family Location", fontWeight = FontWeight.Medium)
                                Text(
                                    "Visible persistent notification stays active when enabled",
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                            Switch(
                                checked = shareLocation,
                                onCheckedChange = { enabled ->
                                    shareLocation = enabled
                                    store.shareLocationEnabled = enabled
                                    if (enabled && !hasLocationAccess) {
                                        val perms = mutableListOf(
                                            Manifest.permission.ACCESS_FINE_LOCATION,
                                            Manifest.permission.ACCESS_COARSE_LOCATION
                                        )
                                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                            perms.add(Manifest.permission.POST_NOTIFICATIONS)
                                        }
                                        permissionLauncher.launch(perms.toTypedArray())
                                    }
                                }
                            )
                        }
                    }
                }

                Card {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text("Privacy Disclosure", fontWeight = FontWeight.SemiBold)
                        Text(
                            "With your consent, FamilyWatch shares foreground app names/durations and (if enabled above) your GPS location. It never records keystrokes, passwords, messages, or screenshots.",
                            style = MaterialTheme.typography.bodySmall
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        OutlinedButton(
                            onClick = {
                                val current = creds ?: return@OutlinedButton
                                scope.launch {
                                    withContext(Dispatchers.IO) {
                                        runCatching { ApiClient.unpair(current) }
                                    }
                                    store.clearCredentials()
                                    FamilyMonitoringService.stop(context)
                                    creds = null
                                }
                            },
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error)
                        ) {
                            Text("Unpair Device")
                        }
                    }
                }
            }
        }
    }
}
