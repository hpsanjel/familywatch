using System.Text.Json.Serialization;

namespace FamilyWatch.Core.Models;

public sealed class ApiEnvelope<T>
{
    [JsonPropertyName("ok")]
    public bool Ok { get; set; }

    [JsonPropertyName("data")]
    public T? Data { get; set; }

    [JsonPropertyName("error")]
    public ApiErrorDetail? Error { get; set; }
}

public sealed class ApiErrorDetail
{
    [JsonPropertyName("code")]
    public string Code { get; set; } = string.Empty;

    [JsonPropertyName("message")]
    public string Message { get; set; } = string.Empty;
}

public sealed class PairingCompleteRequest
{
    [JsonPropertyName("code")]
    public string Code { get; set; } = string.Empty;

    [JsonPropertyName("deviceName")]
    public string? DeviceName { get; set; }

    [JsonPropertyName("operatingSystem")]
    public string OperatingSystem { get; set; } = "Windows";

    [JsonPropertyName("agentVersion")]
    public string AgentVersion { get; set; } = "1.0.0";
}

public sealed class PairingCompleteResponse
{
    [JsonPropertyName("deviceId")]
    public string DeviceId { get; set; } = string.Empty;

    [JsonPropertyName("deviceToken")]
    public string DeviceToken { get; set; } = string.Empty;

    [JsonPropertyName("deviceName")]
    public string DeviceName { get; set; } = string.Empty;

    [JsonPropertyName("syncIntervalSeconds")]
    public int SyncIntervalSeconds { get; set; } = 60;
}

public sealed class HeartbeatRequest
{
    [JsonPropertyName("operatingSystem")]
    public string OperatingSystem { get; set; } = "Windows";

    [JsonPropertyName("agentVersion")]
    public string AgentVersion { get; set; } = "1.0.0";

    [JsonPropertyName("monitoringPaused")]
    public bool MonitoringPaused { get; set; }
}

public sealed class HeartbeatResponse
{
    [JsonPropertyName("status")]
    public string Status { get; set; } = "online";

    [JsonPropertyName("lastSeen")]
    public string LastSeen { get; set; } = string.Empty;

    [JsonPropertyName("ruleStatus")]
    public RuleStatusDto? RuleStatus { get; set; }
}

public sealed class UsageSyncRequest
{
    [JsonPropertyName("sessions")]
    public List<UsageSyncItem> Sessions { get; set; } = new();
}

public sealed class UsageSyncItem
{
    [JsonPropertyName("eventId")]
    public string EventId { get; set; } = string.Empty;

    [JsonPropertyName("appName")]
    public string AppName { get; set; } = string.Empty;

    [JsonPropertyName("processName")]
    public string ProcessName { get; set; } = string.Empty;

    [JsonPropertyName("executableName")]
    public string ExecutableName { get; set; } = string.Empty;

    [JsonPropertyName("pageTitle")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string? PageTitle { get; set; }

    [JsonPropertyName("startedAt")]
    public string StartedAt { get; set; } = string.Empty;

    [JsonPropertyName("endedAt")]
    public string EndedAt { get; set; } = string.Empty;

    [JsonPropertyName("durationSeconds")]
    public int DurationSeconds { get; set; }
}

public sealed class IdleSyncRequest
{
    [JsonPropertyName("sessions")]
    public List<IdleSyncItem> Sessions { get; set; } = new();
}

public sealed class IdleSyncItem
{
    [JsonPropertyName("eventId")]
    public string EventId { get; set; } = string.Empty;

    [JsonPropertyName("startedAt")]
    public string StartedAt { get; set; } = string.Empty;

    [JsonPropertyName("endedAt")]
    public string EndedAt { get; set; } = string.Empty;

    [JsonPropertyName("durationSeconds")]
    public int DurationSeconds { get; set; }
}

public sealed class SyncBatchResponse
{
    [JsonPropertyName("received")]
    public int Received { get; set; }

    [JsonPropertyName("inserted")]
    public int Inserted { get; set; }

    [JsonPropertyName("duplicatesSkipped")]
    public int DuplicatesSkipped { get; set; }

    [JsonPropertyName("ruleStatus")]
    public RuleStatusDto? RuleStatus { get; set; }
}

public sealed class LocationSyncRequest
{
    [JsonPropertyName("pings")]
    public List<LocationSyncItem> Pings { get; set; } = new();
}

public sealed class LocationSyncItem
{
    [JsonPropertyName("eventId")]
    public string EventId { get; set; } = string.Empty;

    [JsonPropertyName("latitude")]
    public double Latitude { get; set; }

    [JsonPropertyName("longitude")]
    public double Longitude { get; set; }

    [JsonPropertyName("accuracyMeters")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public double? AccuracyMeters { get; set; }

    [JsonPropertyName("batteryPercent")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public int? BatteryPercent { get; set; }

    [JsonPropertyName("provider")]
    public string Provider { get; set; } = "windows";

    [JsonPropertyName("recordedAt")]
    public string RecordedAt { get; set; } = string.Empty;
}
