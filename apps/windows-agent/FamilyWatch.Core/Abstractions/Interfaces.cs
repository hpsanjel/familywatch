using FamilyWatch.Core.Models;

namespace FamilyWatch.Core.Abstractions;

public interface IClock
{
    DateTimeOffset UtcNow { get; }
}

public sealed class SystemClock : IClock
{
    public DateTimeOffset UtcNow => DateTimeOffset.UtcNow;
}

public interface IWindowDetector
{
    ForegroundAppInfo? GetForegroundApp();
}

public interface IIdleTimeProvider
{
    TimeSpan GetIdleDuration();
}

public sealed record LocationCaptureResult(
    bool AccessDenied,
    LocationPingRecord? Ping,
    string? Message = null
);

public interface ILocationProvider
{
    Task<LocationCaptureResult> GetCurrentLocationAsync(CancellationToken ct = default);
}

public interface ISessionStore
{
    Task<AgentConfig> LoadConfigAsync(CancellationToken ct = default);
    Task SaveConfigAsync(AgentConfig config, CancellationToken ct = default);
    Task<DeviceCredentials?> LoadCredentialsAsync(CancellationToken ct = default);
    Task SaveCredentialsAsync(DeviceCredentials credentials, CancellationToken ct = default);
    Task ClearCredentialsAsync(CancellationToken ct = default);
    Task<LocalQueueState> LoadQueueStateAsync(CancellationToken ct = default);
    Task EnqueueUsageAsync(UsageSessionRecord record, CancellationToken ct = default);
    Task EnqueueIdleAsync(IdleSessionRecord record, CancellationToken ct = default);
    Task EnqueueLocationAsync(LocationPingRecord record, CancellationToken ct = default);
    Task RemoveSyncedUsageAsync(IEnumerable<string> eventIds, CancellationToken ct = default);
    Task RemoveSyncedIdleAsync(IEnumerable<string> eventIds, CancellationToken ct = default);
    Task RemoveSyncedLocationsAsync(IEnumerable<string> eventIds, CancellationToken ct = default);
    Task SaveInFlightSessionAsync(UsageSessionRecord? session, CancellationToken ct = default);
}

public interface IApiClient
{
    Task<PairingCompleteResponse> CompletePairingAsync(
        string baseUrl,
        PairingCompleteRequest request,
        CancellationToken ct = default);

    Task<HeartbeatResponse> SendHeartbeatAsync(
        string baseUrl,
        string deviceToken,
        HeartbeatRequest request,
        CancellationToken ct = default);

    Task<SyncBatchResponse> SyncUsageAsync(
        string baseUrl,
        string deviceToken,
        UsageSyncRequest request,
        CancellationToken ct = default);

    Task<SyncBatchResponse> SyncIdleAsync(
        string baseUrl,
        string deviceToken,
        IdleSyncRequest request,
        CancellationToken ct = default);

    Task<SyncBatchResponse> SyncLocationAsync(
        string baseUrl,
        string deviceToken,
        LocationSyncRequest request,
        CancellationToken ct = default);

    Task UnpairAsync(
        string baseUrl,
        string deviceToken,
        CancellationToken ct = default);
}
