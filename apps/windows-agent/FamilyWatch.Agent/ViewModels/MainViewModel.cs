using System.Diagnostics;
using System.Windows.Media;
using FamilyWatch.Core.Abstractions;
using FamilyWatch.Core.Models;
using FamilyWatch.Core.Services;

namespace FamilyWatch.Agent.ViewModels;

public enum AgentScreen
{
    Welcome,
    PairDevice,
    MonitoringStatus,
    SyncStatus,
    PrivacyInfo,
    PauseMonitoring,
    UnpairDevice,
}

public sealed class MainViewModel : ObservableObject
{
    private readonly ISessionStore _store;
    private readonly IApiClient _apiClient;
    private readonly SessionTracker _tracker;
    private readonly SyncCoordinator _syncCoordinator;
    private readonly ILocationProvider? _locationProvider;

    private AgentScreen _currentScreen = AgentScreen.Welcome;
    private DeviceCredentials? _credentials;
    private AgentConfig _config = new();
    private string _serverUrlInput = "http://localhost:3000";
    private string _pairingCodeInput = string.Empty;
    private string _deviceNameInput = Environment.MachineName;
    private string _statusMessage = string.Empty;
    private string _errorMessage = string.Empty;
    private bool _isBusy;
    private bool _isPaused;
    private string _currentAppDisplay = "Waiting for foreground app...";
    private string _currentSessionDurationDisplay = "00:00";
    private int _pendingQueueCount;
    private DateTimeOffset? _lastSyncAt;
    private string _lastSyncState = "Not synced yet";
    private int _syncIntervalSeconds = 60;
    private bool _trackBrowserPageTitles = true;
    private bool _shareLocation;
    private DateTimeOffset _lastLocationCapturedAt = DateTimeOffset.MinValue;
    private RuleStatusDto? _ruleStatus;

    public MainViewModel(
        ISessionStore store,
        IApiClient apiClient,
        SessionTracker tracker,
        SyncCoordinator syncCoordinator,
        ILocationProvider? locationProvider = null)
    {
        _store = store;
        _apiClient = apiClient;
        _tracker = tracker;
        _syncCoordinator = syncCoordinator;
        _locationProvider = locationProvider;

        NavigateCommand = new RelayCommand(p =>
        {
            if (p is AgentScreen screen)
            {
                CurrentScreen = screen;
                ErrorMessage = string.Empty;
                StatusMessage = string.Empty;
            }
        });

        PairDeviceCommand = new RelayCommand(async _ => await PairDeviceAsync());
        SyncNowCommand = new RelayCommand(async _ => await SyncNowAsync());
        TogglePauseCommand = new RelayCommand(async _ => await TogglePauseAsync());
        SaveSyncIntervalCommand = new RelayCommand(async _ => await SaveSyncIntervalAsync());
        ToggleBrowserTitlesCommand = new RelayCommand(async _ => await SaveBrowserTitlesSettingAsync());
        ToggleShareLocationCommand = new RelayCommand(async _ => await SaveShareLocationSettingAsync());
        OpenWindowsLocationSettingsCommand = new RelayCommand(_ =>
        {
            Process.Start(new ProcessStartInfo("ms-settings:privacy-location")
            {
                UseShellExecute = true,
            });
        });
        UnpairDeviceCommand = new RelayCommand(async _ => await UnpairDeviceAsync());
    }

    public RelayCommand NavigateCommand { get; }
    public RelayCommand PairDeviceCommand { get; }
    public RelayCommand SyncNowCommand { get; }
    public RelayCommand TogglePauseCommand { get; }
    public RelayCommand SaveSyncIntervalCommand { get; }
    public RelayCommand ToggleBrowserTitlesCommand { get; }
    public RelayCommand ToggleShareLocationCommand { get; }
    public RelayCommand OpenWindowsLocationSettingsCommand { get; }
    public RelayCommand UnpairDeviceCommand { get; }

    public AgentScreen CurrentScreen
    {
        get => _currentScreen;
        set
        {
            if (SetProperty(ref _currentScreen, value))
            {
                OnPropertyChanged(nameof(IsWelcomeScreen));
                OnPropertyChanged(nameof(IsPairScreen));
                OnPropertyChanged(nameof(IsMonitoringScreen));
                OnPropertyChanged(nameof(IsSyncScreen));
                OnPropertyChanged(nameof(IsPrivacyScreen));
                OnPropertyChanged(nameof(IsPauseScreen));
                OnPropertyChanged(nameof(IsUnpairScreen));
            }
        }
    }

    public bool IsWelcomeScreen => CurrentScreen == AgentScreen.Welcome;
    public bool IsPairScreen => CurrentScreen == AgentScreen.PairDevice;
    public bool IsMonitoringScreen => CurrentScreen == AgentScreen.MonitoringStatus;
    public bool IsSyncScreen => CurrentScreen == AgentScreen.SyncStatus;
    public bool IsPrivacyScreen => CurrentScreen == AgentScreen.PrivacyInfo;
    public bool IsPauseScreen => CurrentScreen == AgentScreen.PauseMonitoring;
    public bool IsUnpairScreen => CurrentScreen == AgentScreen.UnpairDevice;

    public bool IsPaired => _credentials is not null;
    public string PairedDeviceName => _credentials?.DeviceName ?? "Not paired";
    public string PairedDeviceId => _credentials?.DeviceId ?? "—";

    public bool IsPaused
    {
        get => _isPaused;
        private set
        {
            if (SetProperty(ref _isPaused, value))
            {
                OnPropertyChanged(nameof(StatusBadgeText));
                OnPropertyChanged(nameof(StatusBadgeBrush));
                OnPropertyChanged(nameof(PauseButtonLabel));
            }
        }
    }

    public string StatusBadgeText => !IsPaired
        ? "Not Paired"
        : IsPaused
            ? "Monitoring Paused"
            : _tracker.IsIdle
                ? "Idle (Not Counting Usage)"
                : "Monitoring Active";

    public System.Windows.Media.Brush StatusBadgeBrush => !IsPaired
        ? new System.Windows.Media.SolidColorBrush(System.Windows.Media.Color.FromRgb(100, 116, 139))
        : IsPaused
            ? new System.Windows.Media.SolidColorBrush(System.Windows.Media.Color.FromRgb(217, 119, 6))
            : new System.Windows.Media.SolidColorBrush(System.Windows.Media.Color.FromRgb(22, 163, 74));

    public string PauseButtonLabel => IsPaused ? "Resume Monitoring" : "Pause Monitoring";

    public string ServerUrlInput { get => _serverUrlInput; set => SetProperty(ref _serverUrlInput, value); }
    public string PairingCodeInput { get => _pairingCodeInput; set => SetProperty(ref _pairingCodeInput, value); }
    public string DeviceNameInput { get => _deviceNameInput; set => SetProperty(ref _deviceNameInput, value); }
    public string StatusMessage { get => _statusMessage; set => SetProperty(ref _statusMessage, value); }
    public string ErrorMessage { get => _errorMessage; set => SetProperty(ref _errorMessage, value); }
    public bool IsBusy { get => _isBusy; set => SetProperty(ref _isBusy, value); }
    public string CurrentAppDisplay { get => _currentAppDisplay; private set => SetProperty(ref _currentAppDisplay, value); }
    public string CurrentSessionDurationDisplay { get => _currentSessionDurationDisplay; private set => SetProperty(ref _currentSessionDurationDisplay, value); }
    public int PendingQueueCount { get => _pendingQueueCount; private set => SetProperty(ref _pendingQueueCount, value); }
    public string LastSyncDisplay => _lastSyncAt.HasValue ? _lastSyncAt.Value.ToLocalTime().ToString("g") : "Never";
    public string LastSyncState { get => _lastSyncState; private set => SetProperty(ref _lastSyncState, value); }

    public int SyncIntervalSeconds
    {
        get => _syncIntervalSeconds;
        set => SetProperty(ref _syncIntervalSeconds, Math.Clamp(value, 15, 600));
    }

    public bool TrackBrowserPageTitles
    {
        get => _trackBrowserPageTitles;
        set => SetProperty(ref _trackBrowserPageTitles, value);
    }

    public bool ShareLocation
    {
        get => _shareLocation;
        set => SetProperty(ref _shareLocation, value);
    }

    public string RuleSummaryDisplay
    {
        get
        {
            if (_ruleStatus is null || !_ruleStatus.HasRule || !_ruleStatus.DailyLimitSeconds.HasValue)
            {
                return "No daily screen-time limit configured.";
            }

            var limitMins = _ruleStatus.DailyLimitSeconds.Value / 60;
            var remMins = (_ruleStatus.RemainingSeconds ?? 0) / 60;
            return $"Daily limit: {limitMins}m · Remaining: {remMins}m ({_ruleStatus.PercentUsed}% used)";
        }
    }

    public async Task InitializeAsync()
    {
        _config = await _store.LoadConfigAsync();
        _credentials = await _store.LoadCredentialsAsync();
        ServerUrlInput = _config.ApiBaseUrl;
        SyncIntervalSeconds = _config.SyncIntervalSeconds;
        TrackBrowserPageTitles = _config.TrackBrowserPageTitles;
        ShareLocation = _config.ShareLocation;

        await _tracker.InitializeAsync();
        RefreshLiveState();

        CurrentScreen = IsPaired ? AgentScreen.MonitoringStatus : AgentScreen.Welcome;
    }

    public async Task RefreshLiveStateAsync()
    {
        var queue = await _store.LoadQueueStateAsync();
        PendingQueueCount = queue.PendingUsage.Count + queue.PendingIdle.Count;
        RefreshLiveState();
    }

    private void RefreshLiveState()
    {
        var app = _tracker.CurrentApp;
        CurrentAppDisplay = IsPaused
            ? "Paused by user"
            : _tracker.IsIdle
                ? "Computer idle (5+ min inactivity)"
                : app is null
                    ? "No active foreground window"
                    : string.IsNullOrWhiteSpace(app.PageTitle)
                        ? $"{app.AppName} ({app.ExecutableName})"
                        : $"{app.AppName} — {app.PageTitle}";

        var dur = _tracker.CurrentSessionDuration;
        CurrentSessionDurationDisplay = $"{(int)dur.TotalMinutes:D2}:{dur.Seconds:D2}";
        OnPropertyChanged(nameof(IsPaired));
        OnPropertyChanged(nameof(PairedDeviceName));
        OnPropertyChanged(nameof(PairedDeviceId));
        OnPropertyChanged(nameof(StatusBadgeText));
        OnPropertyChanged(nameof(StatusBadgeBrush));
        OnPropertyChanged(nameof(RuleSummaryDisplay));
    }

    public async Task PairDeviceAsync()
    {
        ErrorMessage = string.Empty;
        StatusMessage = string.Empty;

        if (string.IsNullOrWhiteSpace(PairingCodeInput))
        {
            ErrorMessage = "Enter the 8-character pairing code from the Parent Dashboard.";
            return;
        }

        IsBusy = true;
        try
        {
            _config.ApiBaseUrl = ServerUrlInput.Trim().TrimEnd('/');
            await _store.SaveConfigAsync(_config);

            var response = await _apiClient.CompletePairingAsync(
                _config.ApiBaseUrl,
                new PairingCompleteRequest
                {
                    Code = PairingCodeInput.Trim(),
                    DeviceName = string.IsNullOrWhiteSpace(DeviceNameInput)
                        ? Environment.MachineName
                        : DeviceNameInput.Trim(),
                    OperatingSystem = Environment.OSVersion.VersionString,
                    AgentVersion = "1.0.0",
                });

            _credentials = new DeviceCredentials
            {
                DeviceId = response.DeviceId,
                DeviceToken = response.DeviceToken,
                DeviceName = response.DeviceName,
                PairedAtUtc = DateTimeOffset.UtcNow,
            };
            await _store.SaveCredentialsAsync(_credentials);

            _config.SyncIntervalSeconds = response.SyncIntervalSeconds;
            SyncIntervalSeconds = response.SyncIntervalSeconds;
            await _store.SaveConfigAsync(_config);

            PairingCodeInput = string.Empty;
            StatusMessage = $"Paired as \"{response.DeviceName}\". Monitoring is active.";
            RefreshLiveState();
            CurrentScreen = AgentScreen.MonitoringStatus;
        }
        catch (Exception ex)
        {
            ErrorMessage = ex.Message;
        }
        finally
        {
            IsBusy = false;
        }
    }

    public async Task SyncNowAsync()
    {
        if (!IsPaired) return;
        IsBusy = true;
        ErrorMessage = string.Empty;
        try
        {
            await _tracker.FlushAsync();

            if (ShareLocation && !IsPaused && _locationProvider is not null &&
                DateTimeOffset.UtcNow - _lastLocationCapturedAt >= TimeSpan.FromMinutes(3))
            {
                var locResult = await _locationProvider.GetCurrentLocationAsync();
                if (locResult.Ping is not null)
                {
                    await _store.EnqueueLocationAsync(locResult.Ping);
                    _lastLocationCapturedAt = DateTimeOffset.UtcNow;
                }
                else if (locResult.AccessDenied)
                {
                    ErrorMessage = locResult.Message ?? "Enable Location in Windows Settings.";
                }
            }

            var outcome = await _syncCoordinator.SyncPendingAsync(IsPaused);
            PendingQueueCount = outcome.PendingCount;
            _ruleStatus = outcome.RuleStatus;
            OnPropertyChanged(nameof(RuleSummaryDisplay));

            if (outcome.IsRevoked)
            {
                await _store.ClearCredentialsAsync();
                _credentials = null;
                ErrorMessage = "This device was revoked from the Parent Dashboard.";
                CurrentScreen = AgentScreen.PairDevice;
                RefreshLiveState();
                return;
            }

            if (outcome.Success)
            {
                _lastSyncAt = DateTimeOffset.UtcNow;
                OnPropertyChanged(nameof(LastSyncDisplay));
                LastSyncState = $"Synced {outcome.UsageSyncedCount} usage & {outcome.IdleSyncedCount} idle records.";
                StatusMessage = LastSyncState;
            }
            else
            {
                LastSyncState = $"Queued locally ({outcome.PendingCount} pending): {outcome.ErrorMessage}";
            }
        }
        finally
        {
            IsBusy = false;
        }
    }

    public async Task TogglePauseAsync()
    {
        if (IsPaused)
        {
            await _tracker.ResumeAsync();
            IsPaused = false;
            StatusMessage = "Monitoring resumed.";
        }
        else
        {
            await _tracker.PauseAsync();
            IsPaused = true;
            StatusMessage = "Monitoring paused. No application usage is recorded while paused.";
        }
        await SyncNowAsync();
        RefreshLiveState();
    }

    public async Task SaveSyncIntervalAsync()
    {
        _config.SyncIntervalSeconds = SyncIntervalSeconds;
        await _store.SaveConfigAsync(_config);
        StatusMessage = $"Sync interval saved ({SyncIntervalSeconds} seconds).";
    }

    public async Task SaveBrowserTitlesSettingAsync()
    {
        _config.TrackBrowserPageTitles = TrackBrowserPageTitles;
        await _store.SaveConfigAsync(_config);
        StatusMessage = TrackBrowserPageTitles
            ? "Browser page title tracking enabled (consented)."
            : "Browser page title tracking disabled.";
    }

    public async Task SaveShareLocationSettingAsync()
    {
        _config.ShareLocation = ShareLocation;
        await _store.SaveConfigAsync(_config);
        if (ShareLocation && _locationProvider is not null)
        {
            var check = await _locationProvider.GetCurrentLocationAsync();
            if (check.AccessDenied)
            {
                ErrorMessage = check.Message ?? "Enable Windows Location in Settings -> Privacy & security -> Location.";
                return;
            }
            if (check.Ping is not null)
            {
                await _store.EnqueueLocationAsync(check.Ping);
                _lastLocationCapturedAt = DateTimeOffset.UtcNow;
                await SyncNowAsync();
            }
        }
        StatusMessage = ShareLocation
            ? "Consented Windows location sharing enabled."
            : "Windows location sharing disabled.";
    }

    public async Task UnpairDeviceAsync()
    {
        if (_credentials is null) return;
        IsBusy = true;
        ErrorMessage = string.Empty;
        try
        {
            await _tracker.FlushAsync();
            try
            {
                await _apiClient.UnpairAsync(_config.ApiBaseUrl, _credentials.DeviceToken);
            }
            catch
            {
                // Always allow local unpairing even if backend is unreachable
            }

            await _store.ClearCredentialsAsync();
            _credentials = null;
            _ruleStatus = null;
            StatusMessage = "Device unpaired cleanly.";
            RefreshLiveState();
            CurrentScreen = AgentScreen.Welcome;
        }
        finally
        {
            IsBusy = false;
        }
    }
}
