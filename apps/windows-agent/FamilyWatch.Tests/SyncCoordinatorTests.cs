using FamilyWatch.Core.Models;
using FamilyWatch.Core.Services;
using Xunit;

namespace FamilyWatch.Tests;

public sealed class SyncCoordinatorTests : IDisposable
{
    private readonly string _tempDir;
    private readonly JsonFileSessionStore _store;

    public SyncCoordinatorTests()
    {
        _tempDir = Path.Combine(Path.GetTempPath(), $"fw-sync-test-{Guid.NewGuid():N}");
        _store = new JsonFileSessionStore(_tempDir);
    }

    public void Dispose()
    {
        if (Directory.Exists(_tempDir))
        {
            Directory.Delete(_tempDir, recursive: true);
        }
    }

    [Fact]
    public async Task OfflineFailure_RetainsQueueAndRetriesWithoutDuplicates()
    {
        await _store.SaveCredentialsAsync(new DeviceCredentials
        {
            DeviceId = "dev_1",
            DeviceToken = "tok_abcdef1234567890",
            DeviceName = "Test Laptop",
        });

        var record = new UsageSessionRecord
        {
            EventId = "evt-unique-001",
            AppName = "Google Chrome",
            ProcessName = "chrome",
            ExecutableName = "chrome.exe",
            StartedAt = new DateTimeOffset(2026, 12, 18, 9, 0, 0, TimeSpan.Zero),
            EndedAt = new DateTimeOffset(2026, 12, 18, 9, 10, 0, TimeSpan.Zero),
            DurationSeconds = 600,
        };
        await _store.EnqueueUsageAsync(record);

        var fakeApi = new FakeApiClient { ThrowNetworkErrorOnUsage = true };
        var coordinator = new SyncCoordinator(_store, fakeApi);

        // First sync fails due to offline network; record must stay in local queue
        var failed = await coordinator.SyncPendingAsync(monitoringPaused: false);
        Assert.False(failed.Success);
        Assert.Equal(1, failed.PendingCount);

        // Network returns; sync succeeds and clears queue
        fakeApi.ThrowNetworkErrorOnUsage = false;
        var ok1 = await coordinator.SyncPendingAsync(monitoringPaused: false);
        Assert.True(ok1.Success);
        Assert.Equal(1, ok1.UsageSyncedCount);
        Assert.Equal(0, ok1.PendingCount);

        // Subsequent sync sends 0 usage items (no duplicate transmission)
        var ok2 = await coordinator.SyncPendingAsync(monitoringPaused: false);
        Assert.True(ok2.Success);
        Assert.Equal(0, ok2.UsageSyncedCount);
        Assert.Single(fakeApi.ReceivedUsage);
    }
}
