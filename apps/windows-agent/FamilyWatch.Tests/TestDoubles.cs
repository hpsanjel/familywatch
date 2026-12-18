using FamilyWatch.Core.Abstractions;
using FamilyWatch.Core.Models;

namespace FamilyWatch.Tests;

internal sealed class FakeClock : IClock
{
    public DateTimeOffset UtcNow { get; set; } =
        new(2026, 12, 18, 10, 0, 0, TimeSpan.Zero);

    public void Advance(TimeSpan delta) => UtcNow += delta;
}

internal sealed class FakeWindowDetector : IWindowDetector
{
    public ForegroundAppInfo? Current { get; set; }
    public ForegroundAppInfo? GetForegroundApp() => Current;
}

internal sealed class FakeIdleTimeProvider : IIdleTimeProvider
{
    public TimeSpan IdleDuration { get; set; } = TimeSpan.Zero;
    public TimeSpan GetIdleDuration() => IdleDuration;
}

internal sealed class FakeApiClient : IApiClient
{
    public List<UsageSyncItem> ReceivedUsage { get; } = new();
    public List<IdleSyncItem> ReceivedIdle { get; } = new();
    public HashSet<string> SeenUsageEventIds { get; } = new();
    public bool ThrowNetworkErrorOnUsage { get; set; }
    public int HeartbeatCalls { get; private set; }

    public Task<PairingCompleteResponse> CompletePairingAsync(
        string baseUrl, PairingCompleteRequest request, CancellationToken ct = default)
    {
        return Task.FromResult(new PairingCompleteResponse
        {
            DeviceId = "dev_123",
            DeviceToken = "tok_secret_1234567890",
            DeviceName = request.DeviceName ?? "Child PC",
            SyncIntervalSeconds = 60,
        });
    }

    public Task<HeartbeatResponse> SendHeartbeatAsync(
        string baseUrl, string deviceToken, HeartbeatRequest request, CancellationToken ct = default)
    {
        HeartbeatCalls++;
        return Task.FromResult(new HeartbeatResponse
        {
            Status = request.MonitoringPaused ? "paused" : "online",
            LastSeen = DateTimeOffset.UtcNow.ToString("O"),
        });
    }

    public Task<SyncBatchResponse> SyncUsageAsync(
        string baseUrl, string deviceToken, UsageSyncRequest request, CancellationToken ct = default)
    {
        if (ThrowNetworkErrorOnUsage)
        {
            throw new HttpRequestException("Simulated network offline");
        }

        int inserted = 0;
        int dupes = 0;
        foreach (var item in request.Sessions)
        {
            ReceivedUsage.Add(item);
            if (SeenUsageEventIds.Add(item.EventId))
                inserted++;
            else
                dupes++;
        }

        return Task.FromResult(new SyncBatchResponse
        {
            Received = request.Sessions.Count,
            Inserted = inserted,
            DuplicatesSkipped = dupes,
        });
    }

    public Task<SyncBatchResponse> SyncIdleAsync(
        string baseUrl, string deviceToken, IdleSyncRequest request, CancellationToken ct = default)
    {
        ReceivedIdle.AddRange(request.Sessions);
        return Task.FromResult(new SyncBatchResponse
        {
            Received = request.Sessions.Count,
            Inserted = request.Sessions.Count,
            DuplicatesSkipped = 0,
        });
    }

    public Task<SyncBatchResponse> SyncLocationAsync(
        string baseUrl, string deviceToken, LocationSyncRequest request, CancellationToken ct = default)
    {
        return Task.FromResult(new SyncBatchResponse
        {
            Received = request.Pings.Count,
            Inserted = request.Pings.Count,
            DuplicatesSkipped = 0,
        });
    }

    public Task UnpairAsync(string baseUrl, string deviceToken, CancellationToken ct = default)
        => Task.CompletedTask;
}
