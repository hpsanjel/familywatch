using System.Drawing;
using System.Windows;
using System.Windows.Forms;
using System.Windows.Threading;
using FamilyWatch.Agent.Native;
using FamilyWatch.Agent.ViewModels;
using FamilyWatch.Core.Abstractions;
using FamilyWatch.Core.Services;

namespace FamilyWatch.Agent;

public partial class App : System.Windows.Application
{
    private Mutex? _singleInstanceMutex;
    private NotifyIcon? _trayIcon;
    private MainWindow? _mainWindow;
    private WindowsSystemMonitor? _systemMonitor;
    private DispatcherTimer? _pollTimer;
    private DispatcherTimer? _syncTimer;
    private MainViewModel? _viewModel;
    private SessionTracker? _tracker;

    protected override async void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        _singleInstanceMutex = new Mutex(true, "FamilyWatchAgent_SingleInstance", out bool createdNew);
        if (!createdNew)
        {
            System.Windows.MessageBox.Show(
                "FamilyWatch Agent is already running. Check the system tray icon.",
                "FamilyWatch",
                MessageBoxButton.OK,
                MessageBoxImage.Information);
            Shutdown();
            return;
        }

        var store = new JsonFileSessionStore();
        var config = await store.LoadConfigAsync();
        var apiClient = new FamilyWatchApiClient();
        var clock = new SystemClock();
        var windowDetector = new WindowsForegroundDetector(() => _viewModel?.TrackBrowserPageTitles ?? config.TrackBrowserPageTitles);
        var idleProvider = new WindowsIdleTimeProvider();

        _tracker = new SessionTracker(
            windowDetector,
            idleProvider,
            store,
            clock,
            TimeSpan.FromSeconds(config.IdleThresholdSeconds));

        var coordinator = new SyncCoordinator(
            store,
            apiClient,
            Environment.OSVersion.VersionString,
            "1.0.0");
        var locationProvider = new WindowsLocationProvider();

        _viewModel = new MainViewModel(store, apiClient, _tracker, coordinator, locationProvider);
        await _viewModel.InitializeAsync();

        _systemMonitor = new WindowsSystemMonitor(_tracker, async () =>
        {
            if (_viewModel is not null && _viewModel.IsPaired)
            {
                await _viewModel.SyncNowAsync();
            }
        });

        _mainWindow = new MainWindow(_viewModel);
        _mainWindow.Closing += (_, args) =>
        {
            // Keep visible in system tray when user closes window
            args.Cancel = true;
            _mainWindow.Hide();
        };

        SetupTrayIcon();
        _mainWindow.Show();

        _pollTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(config.PollIntervalSeconds) };
        _pollTimer.Tick += async (_, _) =>
        {
            if (_viewModel.IsPaired)
            {
                await _tracker.TickAsync();
            }
            await _viewModel.RefreshLiveStateAsync();
            UpdateTrayTooltip();
        };
        _pollTimer.Start();

        _syncTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(config.SyncIntervalSeconds) };
        _syncTimer.Tick += async (_, _) =>
        {
            if (_viewModel.IsPaired)
            {
                await _viewModel.SyncNowAsync();
            }
        };
        _syncTimer.Start();
    }

    private void SetupTrayIcon()
    {
        var menu = new ContextMenuStrip();
        menu.Items.Add("Open FamilyWatch", null, (_, _) => ShowMainWindow());
        menu.Items.Add("Pause / Resume Monitoring", null, async (_, _) =>
        {
            if (_viewModel is not null) await _viewModel.TogglePauseAsync();
            UpdateTrayTooltip();
        });
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Exit FamilyWatch", null, async (_, _) => await ShutdownCleanlyAsync());

        _trayIcon = new NotifyIcon
        {
            Icon = SystemIcons.Shield,
            Visible = true,
            Text = "FamilyWatch — Transparent Monitoring",
            ContextMenuStrip = menu,
        };
        _trayIcon.DoubleClick += (_, _) => ShowMainWindow();
        UpdateTrayTooltip();
    }

    private void UpdateTrayTooltip()
    {
        if (_trayIcon is null || _viewModel is null) return;
        var text = $"FamilyWatch: {_viewModel.StatusBadgeText}";
        _trayIcon.Text = text.Length > 63 ? text[..63] : text;
    }

    private void ShowMainWindow()
    {
        if (_mainWindow is null) return;
        _mainWindow.Show();
        _mainWindow.WindowState = WindowState.Normal;
        _mainWindow.Activate();
    }

    private async Task ShutdownCleanlyAsync()
    {
        _pollTimer?.Stop();
        _syncTimer?.Stop();
        if (_tracker is not null)
        {
            await _tracker.FlushAsync();
        }
        if (_viewModel is not null && _viewModel.IsPaired)
        {
            await _viewModel.SyncNowAsync();
        }
        _systemMonitor?.Dispose();
        if (_trayIcon is not null)
        {
            _trayIcon.Visible = false;
            _trayIcon.Dispose();
        }
        _singleInstanceMutex?.ReleaseMutex();
        _singleInstanceMutex?.Dispose();
        Shutdown();
    }
}
