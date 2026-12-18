using System.Net;
using System.Text;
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

    [Fact]
    public async Task ApiClient_PreservesAuthorizationHeaderAcrossSameHostRedirect()
    {
        var handler = new RedirectTestHandler();
        using var httpClient = new HttpClient(handler);
        var client = new FamilyWatchApiClient(httpClient);

        var res = await client.SendHeartbeatAsync(
            "https://www.example.test",
            "tok_secret_1234567890",
            new HeartbeatRequest { OperatingSystem = "Windows 11", AgentVersion = "1.0.0" });

        Assert.Equal("online", res.Status);
        Assert.Equal(2, handler.Calls);
        Assert.Equal("Bearer tok_secret_1234567890", handler.LastAuthHeader);
    }

    private sealed class RedirectTestHandler : HttpMessageHandler
    {
        public int Calls { get; private set; }
        public string? LastAuthHeader { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            Calls++;
            LastAuthHeader = request.Headers.Authorization?.ToString();

            if (request.RequestUri?.Host == "www.example.test")
            {
                var redirect = new HttpResponseMessage(HttpStatusCode.PermanentRedirect);
                redirect.Headers.Location = new Uri("https://example.test/api/agent/heartbeat");
                return Task.FromResult(redirect);
            }

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(
                    "{\"ok\":true,\"data\":{\"status\":\"online\",\"lastSeen\":\"2026-12-18T12:00:00Z\"}}",
                    Encoding.UTF8,
                    "application/json"),
            });
        }
    }
}
