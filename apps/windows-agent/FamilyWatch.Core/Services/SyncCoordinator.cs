using System.Net;
using FamilyWatch.Core.Abstractions;
using FamilyWatch.Core.Models;

namespace FamilyWatch.Core.Services;

public sealed class SyncOutcome
{
    public bool Success { get; init; }
    public bool IsRevoked { get; init; }
    public int UsageSyncedCount { get; init; }
    public int IdleSyncedCount { get; init; }
    public int PendingCount { get; init; }
    public string? ErrorMessage { get; init; }
    public RuleStatusDto? RuleStatus { get; init; }
}

public sealed class SyncCoordinator
{
    private const int BatchSize = 100;
    private readonly ISessionStore _store;
    private readonly IApiClient _apiClient;
    private readonly string _operatingSystem;
    private readonly string _agentVersion;

    public SyncCoordinator(
        ISessionStore store,
        IApiClient apiClient,
        string operatingSystem = "Windows",
        string agentVersion = "1.0.0")
    {
        _store = store;
        _apiClient = apiClient;
        _operatingSystem = operatingSystem;
        _agentVersion = agentVersion;
    }

    public async Task<SyncOutcome> SyncPendingAsync(
        bool monitoringPaused,
        CancellationToken ct = default)
    {
        var credentials = await _store.LoadCredentialsAsync(ct);
        if (credentials is null || string.IsNullOrWhiteSpace(credentials.DeviceToken))
        {
            return new SyncOutcome { Success = false, ErrorMessage = "Device is not paired." };
        }

        var config = await _store.LoadConfigAsync(ct);
        var queue = await _store.LoadQueueStateAsync(ct);

        int usageSynced = 0;
        int idleSynced = 0;
        RuleStatusDto? latestRuleStatus = null;

        try
        {
            var heartbeat = await _apiClient.SendHeartbeatAsync(
                config.ApiBaseUrl,
                credentials.DeviceToken,
                new HeartbeatRequest
                {
                    OperatingSystem = _operatingSystem,
                    AgentVersion = _agentVersion,
                    MonitoringPaused = monitoringPaused,
                },
                ct);
            latestRuleStatus = heartbeat.RuleStatus;

            foreach (var chunk in queue.PendingUsage.Chunk(BatchSize))
            {
                var request = new UsageSyncRequest
                {
                    Sessions = chunk.Select(u => new UsageSyncItem
                    {
                        EventId = u.EventId,
                        AppName = u.AppName,
                        ProcessName = u.ProcessName,
                        ExecutableName = u.ExecutableName,
                        PageTitle = u.PageTitle,
                        StartedAt = u.StartedAt.UtcDateTime.ToString("O"),
                        EndedAt = u.EndedAt.UtcDateTime.ToString("O"),
                        DurationSeconds = u.DurationSeconds,
                    }).ToList(),
                };

                var response = await _apiClient.SyncUsageAsync(
                    config.ApiBaseUrl,
                    credentials.DeviceToken,
                    request,
                    ct);

                await _store.RemoveSyncedUsageAsync(chunk.Select(c => c.EventId), ct);
                usageSynced += chunk.Length;
                if (response.RuleStatus is not null)
                {
                    latestRuleStatus = response.RuleStatus;
                }
            }

            foreach (var chunk in queue.PendingIdle.Chunk(BatchSize))
            {
                var request = new IdleSyncRequest
                {
                    Sessions = chunk.Select(i => new IdleSyncItem
                    {
                        EventId = i.EventId,
                        StartedAt = i.StartedAt.UtcDateTime.ToString("O"),
                        EndedAt = i.EndedAt.UtcDateTime.ToString("O"),
                        DurationSeconds = i.DurationSeconds,
                    }).ToList(),
                };

                await _apiClient.SyncIdleAsync(
                    config.ApiBaseUrl,
                    credentials.DeviceToken,
                    request,
                    ct);

                await _store.RemoveSyncedIdleAsync(chunk.Select(c => c.EventId), ct);
                idleSynced += chunk.Length;
            }

            foreach (var chunk in queue.PendingLocations.Chunk(50))
            {
                var request = new LocationSyncRequest
                {
                    Pings = chunk.Select(p => new LocationSyncItem
                    {
                        EventId = p.EventId,
                        Latitude = p.Latitude,
                        Longitude = p.Longitude,
                        AccuracyMeters = p.AccuracyMeters,
                        BatteryPercent = p.BatteryPercent,
                        Provider = p.Provider,
                        RecordedAt = p.RecordedAt.UtcDateTime.ToString("O"),
                    }).ToList(),
                };

                await _apiClient.SyncLocationAsync(
                    config.ApiBaseUrl,
                    credentials.DeviceToken,
                    request,
                    ct);

                await _store.RemoveSyncedLocationsAsync(chunk.Select(c => c.EventId), ct);
            }

            var updatedQueue = await _store.LoadQueueStateAsync(ct);
            return new SyncOutcome
            {
                Success = true,
                UsageSyncedCount = usageSynced,
                IdleSyncedCount = idleSynced,
                PendingCount = updatedQueue.PendingUsage.Count + updatedQueue.PendingIdle.Count + updatedQueue.PendingLocations.Count,
                RuleStatus = latestRuleStatus,
            };
        }
        catch (FamilyWatchApiException ex) when (
            ex.StatusCode == HttpStatusCode.Forbidden ||
            ex.StatusCode == HttpStatusCode.Unauthorized)
        {
            var remaining = await _store.LoadQueueStateAsync(ct);
            return new SyncOutcome
            {
                Success = false,
                IsRevoked = ex.ErrorCode == "DEVICE_REVOKED",
                UsageSyncedCount = usageSynced,
                IdleSyncedCount = idleSynced,
                PendingCount = remaining.PendingUsage.Count + remaining.PendingIdle.Count,
                ErrorMessage = ex.Message,
            };
        }
        catch (Exception ex)
        {
            var remaining = await _store.LoadQueueStateAsync(ct);
            return new SyncOutcome
            {
                Success = false,
                UsageSyncedCount = usageSynced,
                IdleSyncedCount = idleSynced,
                PendingCount = remaining.PendingUsage.Count + remaining.PendingIdle.Count,
                ErrorMessage = ex.Message,
            };
        }
    }
}
