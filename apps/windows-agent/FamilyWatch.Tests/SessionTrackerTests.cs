using FamilyWatch.Core.Models;
using FamilyWatch.Core.Services;
using Xunit;

namespace FamilyWatch.Tests;

public sealed class SessionTrackerTests : IDisposable
{
    private readonly string _tempDir;
    private readonly JsonFileSessionStore _store;
    private readonly FakeClock _clock;
    private readonly FakeWindowDetector _windowDetector;
    private readonly FakeIdleTimeProvider _idleProvider;

    public SessionTrackerTests()
    {
        _tempDir = Path.Combine(Path.GetTempPath(), $"fw-test-{Guid.NewGuid():N}");
        _store = new JsonFileSessionStore(_tempDir);
        _clock = new FakeClock();
        _windowDetector = new FakeWindowDetector();
        _idleProvider = new FakeIdleTimeProvider();
    }

    public void Dispose()
    {
        if (Directory.Exists(_tempDir))
        {
            Directory.Delete(_tempDir, recursive: true);
        }
    }

    [Fact]
    public async Task Chrome15m_Minecraft30m_Idle10m_ProducesExactNonOverlappingDurations()
    {
        var tracker = new SessionTracker(
            _windowDetector, _idleProvider, _store, _clock, TimeSpan.FromMinutes(5));

        // 10:00 -> 10:15 Google Chrome (15 minutes = 900s)
        _windowDetector.Current = AppNameNormalizer.Normalize("chrome");
        await tracker.TickAsync();

        _clock.Advance(TimeSpan.FromMinutes(15));
        // 10:15 Switch to Minecraft
        _windowDetector.Current = AppNameNormalizer.Normalize("Minecraft.Windows");
        await tracker.TickAsync();

        // 10:15 -> 10:45 Minecraft active (30 minutes = 1800s)
        _clock.Advance(TimeSpan.FromMinutes(30));
        await tracker.TickAsync();

        // User stops input at 10:45. At 10:50, idle duration reaches 5 minutes.
        _clock.Advance(TimeSpan.FromMinutes(5));
        _idleProvider.IdleDuration = TimeSpan.FromMinutes(5);
        await tracker.TickAsync();

        // At 10:55, user is still idle (10 minutes total idle) and then returns with input
        _clock.Advance(TimeSpan.FromMinutes(5));
        _idleProvider.IdleDuration = TimeSpan.FromMinutes(10);
        await tracker.TickAsync();

        // User resumes activity at 10:55
        _idleProvider.IdleDuration = TimeSpan.Zero;
        await tracker.TickAsync();

        var queue = await _store.LoadQueueStateAsync();
        Assert.Equal(2, queue.PendingUsage.Count);
        Assert.Single(queue.PendingIdle);

        var chrome = queue.PendingUsage[0];
        var minecraft = queue.PendingUsage[1];
        var idle = queue.PendingIdle[0];

        Assert.Equal("Google Chrome", chrome.AppName);
        Assert.Equal(900, chrome.DurationSeconds);

        Assert.Equal("Minecraft", minecraft.AppName);
        Assert.Equal(1800, minecraft.DurationSeconds);

        Assert.Equal(600, idle.DurationSeconds);
        Assert.Equal(minecraft.EndedAt, idle.StartedAt);
    }

    [Fact]
    public async Task SleepAndLock_ClosesActiveSessionWithoutPhantomTime()
    {
        var tracker = new SessionTracker(
            _windowDetector, _idleProvider, _store, _clock, TimeSpan.FromMinutes(5));

        _windowDetector.Current = AppNameNormalizer.Normalize("code");
        await tracker.TickAsync();

        // 10 minutes active
        _clock.Advance(TimeSpan.FromMinutes(10));
        await tracker.TickAsync();

        // Laptop goes to sleep / locks at 10:10
        await tracker.OnSystemLockedOrSuspendedAsync();

        // 2 hours pass while sleeping
        _clock.Advance(TimeSpan.FromHours(2));
        await tracker.TickAsync(); // Should be ignored while suspended

        // Laptop wakes up at 12:10
        await tracker.OnSystemUnlockedOrResumedAsync();
        await tracker.TickAsync();
        _clock.Advance(TimeSpan.FromMinutes(5));
        await tracker.FlushAsync();

        var queue = await _store.LoadQueueStateAsync();
        Assert.Equal(2, queue.PendingUsage.Count);
        Assert.Equal(600, queue.PendingUsage[0].DurationSeconds);
        Assert.Equal(300, queue.PendingUsage[1].DurationSeconds);
    }

    [Fact]
    public async Task AgentRestart_RecoversInFlightSessionFromLocalStore()
    {
        var tracker1 = new SessionTracker(
            _windowDetector, _idleProvider, _store, _clock);

        _windowDetector.Current = AppNameNormalizer.Normalize("msedge");
        await tracker1.TickAsync();
        _clock.Advance(TimeSpan.FromMinutes(7));
        await tracker1.TickAsync();

        // Simulate abrupt restart by constructing a new SessionTracker without FlushAsync
        var tracker2 = new SessionTracker(
            _windowDetector, _idleProvider, _store, _clock);
        await tracker2.InitializeAsync();

        var queue = await _store.LoadQueueStateAsync();
        Assert.Single(queue.PendingUsage);
        Assert.Equal("Microsoft Edge", queue.PendingUsage[0].AppName);
        Assert.Equal(420, queue.PendingUsage[0].DurationSeconds);
        Assert.Null(queue.InFlightSession);
    }

    [Fact]
    public async Task BrowserPageTitles_SplitSessionsPerPageAndIgnoreNonBrowserTitles()
    {
        var tracker = new SessionTracker(
            _windowDetector, _idleProvider, _store, _clock);

        _windowDetector.Current = AppNameNormalizer.Normalize(
            "chrome", "chrome.exe", "Lo-fi Study Music - YouTube - Google Chrome");
        await tracker.TickAsync();

        _clock.Advance(TimeSpan.FromMinutes(2));
        _windowDetector.Current = AppNameNormalizer.Normalize(
            "chrome", "chrome.exe", "Solar System - Wikipedia - Google Chrome");
        await tracker.TickAsync();

        _clock.Advance(TimeSpan.FromMinutes(3));
        _windowDetector.Current = AppNameNormalizer.Normalize(
            "winword", "WINWORD.EXE", "Private Diary.docx - Word");
        await tracker.TickAsync();

        _clock.Advance(TimeSpan.FromMinutes(1));
        await tracker.FlushAsync();

        var queue = await _store.LoadQueueStateAsync();
        Assert.Equal(3, queue.PendingUsage.Count);
        Assert.Equal("Lo-fi Study Music - YouTube", queue.PendingUsage[0].PageTitle);
        Assert.Equal(120, queue.PendingUsage[0].DurationSeconds);
        Assert.Equal("Solar System - Wikipedia", queue.PendingUsage[1].PageTitle);
        Assert.Equal(180, queue.PendingUsage[1].DurationSeconds);
        Assert.Null(queue.PendingUsage[2].PageTitle);
        Assert.Equal(60, queue.PendingUsage[2].DurationSeconds);
    }
}
