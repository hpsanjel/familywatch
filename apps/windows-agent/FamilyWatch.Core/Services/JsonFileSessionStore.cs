using System.Text.Json;
using FamilyWatch.Core.Abstractions;
using FamilyWatch.Core.Models;

namespace FamilyWatch.Core.Services;

public sealed class JsonFileSessionStore : ISessionStore
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNameCaseInsensitive = true,
    };

    private readonly string _baseDirectory;
    private readonly string _configPath;
    private readonly string _credentialsPath;
    private readonly string _queuePath;
    private readonly SemaphoreSlim _ioGate = new(1, 1);

    public JsonFileSessionStore(string? baseDirectory = null)
    {
        _baseDirectory = baseDirectory ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "FamilyWatch");
        Directory.CreateDirectory(_baseDirectory);
        _configPath = Path.Combine(_baseDirectory, "config.json");
        _credentialsPath = Path.Combine(_baseDirectory, "credentials.json");
        _queuePath = Path.Combine(_baseDirectory, "queue.json");
    }

    public async Task<AgentConfig> LoadConfigAsync(CancellationToken ct = default)
    {
        await _ioGate.WaitAsync(ct);
        try
        {
            return await ReadJsonAsync<AgentConfig>(_configPath, ct) ?? new AgentConfig();
        }
        finally
        {
            _ioGate.Release();
        }
    }

    public async Task SaveConfigAsync(AgentConfig config, CancellationToken ct = default)
    {
        await _ioGate.WaitAsync(ct);
        try
        {
            await WriteJsonAtomicAsync(_configPath, config, ct);
        }
        finally
        {
            _ioGate.Release();
        }
    }

    public async Task<DeviceCredentials?> LoadCredentialsAsync(CancellationToken ct = default)
    {
        await _ioGate.WaitAsync(ct);
        try
        {
            return await ReadJsonAsync<DeviceCredentials>(_credentialsPath, ct);
        }
        finally
        {
            _ioGate.Release();
        }
    }

    public async Task SaveCredentialsAsync(DeviceCredentials credentials, CancellationToken ct = default)
    {
        await _ioGate.WaitAsync(ct);
        try
        {
            await WriteJsonAtomicAsync(_credentialsPath, credentials, ct);
        }
        finally
        {
            _ioGate.Release();
        }
    }

    public Task ClearCredentialsAsync(CancellationToken ct = default)
    {
        if (File.Exists(_credentialsPath))
        {
            File.Delete(_credentialsPath);
        }
        return Task.CompletedTask;
    }

    public async Task<LocalQueueState> LoadQueueStateAsync(CancellationToken ct = default)
    {
        await _ioGate.WaitAsync(ct);
        try
        {
            return await ReadJsonAsync<LocalQueueState>(_queuePath, ct) ?? new LocalQueueState();
        }
        finally
        {
            _ioGate.Release();
        }
    }

    public async Task EnqueueUsageAsync(UsageSessionRecord record, CancellationToken ct = default)
    {
        await _ioGate.WaitAsync(ct);
        try
        {
            var state = await ReadJsonAsync<LocalQueueState>(_queuePath, ct) ?? new LocalQueueState();
            if (!state.PendingUsage.Any(u => u.EventId == record.EventId))
            {
                state.PendingUsage.Add(record);
                await WriteJsonAtomicAsync(_queuePath, state, ct);
            }
        }
        finally
        {
            _ioGate.Release();
        }
    }

    public async Task EnqueueIdleAsync(IdleSessionRecord record, CancellationToken ct = default)
    {
        await _ioGate.WaitAsync(ct);
        try
        {
            var state = await ReadJsonAsync<LocalQueueState>(_queuePath, ct) ?? new LocalQueueState();
            if (!state.PendingIdle.Any(i => i.EventId == record.EventId))
            {
                state.PendingIdle.Add(record);
                await WriteJsonAtomicAsync(_queuePath, state, ct);
            }
        }
        finally
        {
            _ioGate.Release();
        }
    }

    public async Task RemoveSyncedUsageAsync(IEnumerable<string> eventIds, CancellationToken ct = default)
    {
        var idSet = eventIds.ToHashSet(StringComparer.Ordinal);
        if (idSet.Count == 0) return;

        await _ioGate.WaitAsync(ct);
        try
        {
            var state = await ReadJsonAsync<LocalQueueState>(_queuePath, ct) ?? new LocalQueueState();
            state.PendingUsage.RemoveAll(u => idSet.Contains(u.EventId));
            await WriteJsonAtomicAsync(_queuePath, state, ct);
        }
        finally
        {
            _ioGate.Release();
        }
    }

    public async Task RemoveSyncedIdleAsync(IEnumerable<string> eventIds, CancellationToken ct = default)
    {
        var idSet = eventIds.ToHashSet(StringComparer.Ordinal);
        if (idSet.Count == 0) return;

        await _ioGate.WaitAsync(ct);
        try
        {
            var state = await ReadJsonAsync<LocalQueueState>(_queuePath, ct) ?? new LocalQueueState();
            state.PendingIdle.RemoveAll(i => idSet.Contains(i.EventId));
            await WriteJsonAtomicAsync(_queuePath, state, ct);
        }
        finally
        {
            _ioGate.Release();
        }
    }

    public async Task EnqueueLocationAsync(LocationPingRecord record, CancellationToken ct = default)
    {
        await _ioGate.WaitAsync(ct);
        try
        {
            var state = await ReadJsonAsync<LocalQueueState>(_queuePath, ct) ?? new LocalQueueState();
            if (!state.PendingLocations.Any(l => l.EventId == record.EventId))
            {
                state.PendingLocations.Add(record);
                if (state.PendingLocations.Count > 100)
                {
                    state.PendingLocations = state.PendingLocations.TakeLast(100).ToList();
                }
                await WriteJsonAtomicAsync(_queuePath, state, ct);
            }
        }
        finally
        {
            _ioGate.Release();
        }
    }

    public async Task RemoveSyncedLocationsAsync(IEnumerable<string> eventIds, CancellationToken ct = default)
    {
        var idSet = eventIds.ToHashSet(StringComparer.Ordinal);
        if (idSet.Count == 0) return;

        await _ioGate.WaitAsync(ct);
        try
        {
            var state = await ReadJsonAsync<LocalQueueState>(_queuePath, ct) ?? new LocalQueueState();
            state.PendingLocations.RemoveAll(l => idSet.Contains(l.EventId));
            await WriteJsonAtomicAsync(_queuePath, state, ct);
        }
        finally
        {
            _ioGate.Release();
        }
    }

    public async Task SaveInFlightSessionAsync(UsageSessionRecord? session, CancellationToken ct = default)
    {
        await _ioGate.WaitAsync(ct);
        try
        {
            var state = await ReadJsonAsync<LocalQueueState>(_queuePath, ct) ?? new LocalQueueState();
            state.InFlightSession = session;
            await WriteJsonAtomicAsync(_queuePath, state, ct);
        }
        finally
        {
            _ioGate.Release();
        }
    }

    private static async Task<T?> ReadJsonAsync<T>(string path, CancellationToken ct)
    {
        if (!File.Exists(path)) return default;
        var json = await File.ReadAllTextAsync(path, ct);
        if (string.IsNullOrWhiteSpace(json)) return default;
        return JsonSerializer.Deserialize<T>(json, JsonOptions);
    }

    private static async Task WriteJsonAtomicAsync<T>(string path, T value, CancellationToken ct)
    {
        var directory = Path.GetDirectoryName(path)!;
        Directory.CreateDirectory(directory);
        var tempPath = $"{path}.{Guid.NewGuid():N}.tmp";
        var json = JsonSerializer.Serialize(value, JsonOptions);
        await File.WriteAllTextAsync(tempPath, json, ct);
        File.Move(tempPath, path, overwrite: true);
    }
}
