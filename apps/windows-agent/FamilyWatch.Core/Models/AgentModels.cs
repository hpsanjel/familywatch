namespace FamilyWatch.Core.Models;

public sealed class AgentConfig
{
    public string ApiBaseUrl { get; set; } = "http://localhost:3000";
    public int SyncIntervalSeconds { get; set; } = 60;
    public int HeartbeatIntervalSeconds { get; set; } = 60;
    public int IdleThresholdSeconds { get; set; } = 300; // 5 minutes
    public int PollIntervalSeconds { get; set; } = 5;
    public bool TrackBrowserPageTitles { get; set; } = true;
    public bool ShareLocation { get; set; } = false;
}

public sealed class DeviceCredentials
{
    public string DeviceId { get; set; } = string.Empty;
    public string DeviceToken { get; set; } = string.Empty;
    public string DeviceName { get; set; } = string.Empty;
    public DateTimeOffset PairedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed record ForegroundAppInfo(
    string AppName,
    string ProcessName,
    string ExecutableName,
    string? PageTitle = null
);

public sealed class UsageSessionRecord
{
    public string EventId { get; set; } = string.Empty;
    public string AppName { get; set; } = string.Empty;
    public string ProcessName { get; set; } = string.Empty;
    public string ExecutableName { get; set; } = string.Empty;
    public string? PageTitle { get; set; }
    public DateTimeOffset StartedAt { get; set; }
    public DateTimeOffset EndedAt { get; set; }
    public int DurationSeconds { get; set; }
}

public sealed class IdleSessionRecord
{
    public string EventId { get; set; } = string.Empty;
    public DateTimeOffset StartedAt { get; set; }
    public DateTimeOffset EndedAt { get; set; }
    public int DurationSeconds { get; set; }
}

public sealed class LocationPingRecord
{
    public string EventId { get; set; } = string.Empty;
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public double? AccuracyMeters { get; set; }
    public int? BatteryPercent { get; set; }
    public string Provider { get; set; } = "windows";
    public DateTimeOffset RecordedAt { get; set; }
}

public sealed class LocalQueueState
{
    public List<UsageSessionRecord> PendingUsage { get; set; } = new();
    public List<IdleSessionRecord> PendingIdle { get; set; } = new();
    public List<LocationPingRecord> PendingLocations { get; set; } = new();
    public UsageSessionRecord? InFlightSession { get; set; }
}

public sealed class RuleStatusDto
{
    public bool HasRule { get; set; }
    public int? DailyLimitSeconds { get; set; }
    public int? RemainingSeconds { get; set; }
    public int WarningThresholdPercent { get; set; }
    public int PercentUsed { get; set; }
    public bool IsWarning { get; set; }
    public bool IsLimitExceeded { get; set; }
    public bool WithinAllowedSchedule { get; set; } = true;
}
