using FamilyWatch.Core.Services;
using Microsoft.Win32;

namespace FamilyWatch.Agent.Native;

public sealed class WindowsSystemMonitor : IDisposable
{
    private readonly SessionTracker _tracker;
    private readonly Func<Task>? _onBeforeSuspendAsync;
    private bool _disposed;

    public WindowsSystemMonitor(SessionTracker tracker, Func<Task>? onBeforeSuspendAsync = null)
    {
        _tracker = tracker;
        _onBeforeSuspendAsync = onBeforeSuspendAsync;
        SystemEvents.SessionSwitch += OnSessionSwitch;
        SystemEvents.PowerModeChanged += OnPowerModeChanged;
    }

    private async void OnSessionSwitch(object sender, SessionSwitchEventArgs e)
    {
        try
        {
            if (e.Reason == SessionSwitchReason.SessionLock ||
                e.Reason == SessionSwitchReason.ConsoleDisconnect ||
                e.Reason == SessionSwitchReason.RemoteDisconnect)
            {
                await _tracker.OnSystemLockedOrSuspendedAsync();
                if (_onBeforeSuspendAsync is not null)
                {
                    await _onBeforeSuspendAsync();
                }
            }
            else if (e.Reason == SessionSwitchReason.SessionUnlock ||
                     e.Reason == SessionSwitchReason.ConsoleConnect ||
                     e.Reason == SessionSwitchReason.RemoteConnect)
            {
                await _tracker.OnSystemUnlockedOrResumedAsync();
            }
        }
        catch
        {
            // Prevent unhandled async void exceptions in event handlers
        }
    }

    private async void OnPowerModeChanged(object sender, PowerModeChangedEventArgs e)
    {
        try
        {
            if (e.Mode == PowerModes.Suspend)
            {
                await _tracker.OnSystemLockedOrSuspendedAsync();
                if (_onBeforeSuspendAsync is not null)
                {
                    await _onBeforeSuspendAsync();
                }
            }
            else if (e.Mode == PowerModes.Resume)
            {
                await _tracker.OnSystemUnlockedOrResumedAsync();
            }
        }
        catch
        {
            // Prevent unhandled async void exceptions in event handlers
        }
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        SystemEvents.SessionSwitch -= OnSessionSwitch;
        SystemEvents.PowerModeChanged -= OnPowerModeChanged;
    }
}
