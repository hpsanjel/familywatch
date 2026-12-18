using FamilyWatch.Core.Abstractions;
using FamilyWatch.Core.Models;

namespace FamilyWatch.Core.Services;

public sealed class SessionTracker
{
    private readonly IWindowDetector _windowDetector;
    private readonly IIdleTimeProvider _idleTimeProvider;
    private readonly ISessionStore _store;
    private readonly IClock _clock;
    private readonly SemaphoreSlim _gate = new(1, 1);

    private TimeSpan _idleThreshold;
    private UsageSessionRecord? _currentUsage;
    private IdleSessionRecord? _currentIdle;
    private bool _isPaused;
    private bool _isSystemSuspended;
    private DateTimeOffset? _lastBoundaryUtc;

    public SessionTracker(
        IWindowDetector windowDetector,
        IIdleTimeProvider idleTimeProvider,
        ISessionStore store,
        IClock clock,
        TimeSpan? idleThreshold = null)
    {
        _windowDetector = windowDetector;
        _idleTimeProvider = idleTimeProvider;
        _store = store;
        _clock = clock;
        _idleThreshold = idleThreshold ?? TimeSpan.FromMinutes(5);
    }

    public bool IsPaused => _isPaused;
    public bool IsSystemSuspended => _isSystemSuspended;
    public bool IsIdle => _currentIdle is not null;
    public ForegroundAppInfo? CurrentApp => _currentUsage is null
        ? null
        : new ForegroundAppInfo(
            _currentUsage.AppName,
            _currentUsage.ProcessName,
            _currentUsage.ExecutableName,
            _currentUsage.PageTitle);

    public TimeSpan CurrentSessionDuration => _currentUsage is null
        ? TimeSpan.Zero
        : _clock.UtcNow - _currentUsage.StartedAt;

    public void UpdateIdleThreshold(TimeSpan threshold)
    {
        _idleThreshold = threshold;
    }

    public async Task InitializeAsync(CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            var queue = await _store.LoadQueueStateAsync(ct);
            if (queue.InFlightSession is not null)
            {
                var recovered = queue.InFlightSession;
                var duration = (int)Math.Floor((recovered.EndedAt - recovered.StartedAt).TotalSeconds);
                if (duration >= 1)
                {
                    recovered.DurationSeconds = duration;
                    await _store.EnqueueUsageAsync(recovered, ct);
                }
                await _store.SaveInFlightSessionAsync(null, ct);
            }
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task TickAsync(CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            if (_isPaused || _isSystemSuspended)
            {
                return;
            }

            var now = _clock.UtcNow;
            var idleDuration = _idleTimeProvider.GetIdleDuration();

            if (idleDuration >= _idleThreshold)
            {
                var idleStartedAt = now - idleDuration;
                if (_lastBoundaryUtc.HasValue && idleStartedAt < _lastBoundaryUtc.Value)
                {
                    idleStartedAt = _lastBoundaryUtc.Value;
                }

                if (_currentUsage is not null)
                {
                    var activeEnd = idleStartedAt > _currentUsage.StartedAt
                        ? idleStartedAt
                        : _currentUsage.StartedAt;
                    await CloseCurrentUsageAsync(activeEnd, ct);
                }

                if (_currentIdle is null)
                {
                    _currentIdle = new IdleSessionRecord
                    {
                        EventId = Guid.NewGuid().ToString("N"),
                        StartedAt = idleStartedAt,
                        EndedAt = now,
                        DurationSeconds = Math.Max(1, (int)Math.Round((now - idleStartedAt).TotalSeconds)),
                    };
                }
                else
                {
                    _currentIdle.EndedAt = now;
                    _currentIdle.DurationSeconds = Math.Max(
                        1,
                        (int)Math.Round((now - _currentIdle.StartedAt).TotalSeconds));
                }

                return;
            }

            // User is active
            if (_currentIdle is not null)
            {
                await CloseCurrentIdleAsync(now, ct);
            }

            var foreground = _windowDetector.GetForegroundApp();
            if (foreground is null)
            {
                if (_currentUsage is not null)
                {
                    await CloseCurrentUsageAsync(now, ct);
                }
                return;
            }

            if (_currentUsage is null)
            {
                await StartNewUsageAsync(foreground, now, ct);
                return;
            }

            var sameApp = string.Equals(
                _currentUsage.ExecutableName,
                foreground.ExecutableName,
                StringComparison.OrdinalIgnoreCase) &&
                string.Equals(
                    _currentUsage.PageTitle,
                    foreground.PageTitle,
                    StringComparison.Ordinal);

            if (!sameApp)
            {
                await CloseCurrentUsageAsync(now, ct);
                await StartNewUsageAsync(foreground, now, ct);
            }
            else
            {
                _currentUsage.EndedAt = now;
                _currentUsage.DurationSeconds = Math.Max(
                    1,
                    (int)Math.Round((now - _currentUsage.StartedAt).TotalSeconds));
                await _store.SaveInFlightSessionAsync(_currentUsage, ct);
            }
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task PauseAsync(CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            if (_isPaused) return;
            _isPaused = true;
            var now = _clock.UtcNow;
            await CloseActiveSessionsAsync(now, ct);
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task ResumeAsync(CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            if (!_isPaused) return;
            _isPaused = false;
            _lastBoundaryUtc = _clock.UtcNow;
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task OnSystemLockedOrSuspendedAsync(CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            if (_isSystemSuspended) return;
            _isSystemSuspended = true;
            var now = _clock.UtcNow;
            await CloseActiveSessionsAsync(now, ct);
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task OnSystemUnlockedOrResumedAsync(CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            _isSystemSuspended = false;
            _lastBoundaryUtc = _clock.UtcNow;
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task FlushAsync(CancellationToken ct = default)
    {
        await _gate.WaitAsync(ct);
        try
        {
            var now = _clock.UtcNow;
            await CloseActiveSessionsAsync(now, ct);
        }
        finally
        {
            _gate.Release();
        }
    }

    private async Task StartNewUsageAsync(
        ForegroundAppInfo app,
        DateTimeOffset startedAt,
        CancellationToken ct)
    {
        _currentUsage = new UsageSessionRecord
        {
            EventId = Guid.NewGuid().ToString("N"),
            AppName = app.AppName,
            ProcessName = app.ProcessName,
            ExecutableName = app.ExecutableName,
            PageTitle = app.PageTitle,
            StartedAt = startedAt,
            EndedAt = startedAt,
            DurationSeconds = 0,
        };
        await _store.SaveInFlightSessionAsync(_currentUsage, ct);
    }

    private async Task CloseCurrentUsageAsync(DateTimeOffset endedAt, CancellationToken ct)
    {
        if (_currentUsage is null) return;

        var effectiveEnd = endedAt >= _currentUsage.StartedAt
            ? endedAt
            : _currentUsage.StartedAt;
        var duration = (int)Math.Round((effectiveEnd - _currentUsage.StartedAt).TotalSeconds);

        if (duration >= 1)
        {
            _currentUsage.EndedAt = effectiveEnd;
            _currentUsage.DurationSeconds = duration;
            await _store.EnqueueUsageAsync(_currentUsage, ct);
        }

        _lastBoundaryUtc = effectiveEnd;
        _currentUsage = null;
        await _store.SaveInFlightSessionAsync(null, ct);
    }

    private async Task CloseCurrentIdleAsync(DateTimeOffset endedAt, CancellationToken ct)
    {
        if (_currentIdle is null) return;

        var effectiveEnd = endedAt >= _currentIdle.StartedAt
            ? endedAt
            : _currentIdle.StartedAt;
        var duration = (int)Math.Round((effectiveEnd - _currentIdle.StartedAt).TotalSeconds);

        if (duration >= 1)
        {
            _currentIdle.EndedAt = effectiveEnd;
            _currentIdle.DurationSeconds = duration;
            await _store.EnqueueIdleAsync(_currentIdle, ct);
        }

        _lastBoundaryUtc = effectiveEnd;
        _currentIdle = null;
    }

    private async Task CloseActiveSessionsAsync(DateTimeOffset now, CancellationToken ct)
    {
        if (_currentUsage is not null)
        {
            await CloseCurrentUsageAsync(now, ct);
        }
        if (_currentIdle is not null)
        {
            await CloseCurrentIdleAsync(now, ct);
        }
    }
}
