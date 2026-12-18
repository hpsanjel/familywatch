using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using FamilyWatch.Core.Abstractions;
using FamilyWatch.Core.Models;
using FamilyWatch.Core.Services;

namespace FamilyWatch.Agent.Native;

internal static class NativeMethods
{
    [StructLayout(LayoutKind.Sequential)]
    public struct LASTINPUTINFO
    {
        public uint cbSize;
        public uint dwTime;
    }

    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowTextLength(IntPtr hWnd);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    public static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);
}

public sealed class WindowsForegroundDetector : IWindowDetector
{
    private readonly Func<bool> _shouldTrackBrowserTitles;

    public WindowsForegroundDetector(Func<bool>? shouldTrackBrowserTitles = null)
    {
        _shouldTrackBrowserTitles = shouldTrackBrowserTitles ?? (() => true);
    }

    public ForegroundAppInfo? GetForegroundApp()
    {
        var hwnd = NativeMethods.GetForegroundWindow();
        if (hwnd == IntPtr.Zero)
        {
            return null;
        }

        NativeMethods.GetWindowThreadProcessId(hwnd, out var processId);
        if (processId == 0)
        {
            return null;
        }

        try
        {
            using var process = Process.GetProcessById((int)processId);
            var processName = process.ProcessName;
            string? executableName = null;

            try
            {
                executableName = process.MainModule?.ModuleName;
            }
            catch
            {
                // Access denied on elevated/system processes; fallback to processName.exe
            }

            var resolvedExe = string.IsNullOrWhiteSpace(executableName)
                ? $"{processName}.exe"
                : executableName;

            string? rawBrowserTitle = null;
            if (_shouldTrackBrowserTitles() && AppNameNormalizer.IsBrowserExecutable(resolvedExe))
            {
                rawBrowserTitle = ReadWindowTitle(hwnd);
            }

            return AppNameNormalizer.Normalize(processName, executableName, rawBrowserTitle);
        }
        catch
        {
            return null;
        }
    }

    private static string? ReadWindowTitle(IntPtr hwnd)
    {
        int length = NativeMethods.GetWindowTextLength(hwnd);
        if (length <= 0) return null;
        var sb = new StringBuilder(Math.Min(length + 1, 512));
        int copied = NativeMethods.GetWindowText(hwnd, sb, sb.Capacity);
        return copied > 0 ? sb.ToString() : null;
    }
}

public sealed class WindowsIdleTimeProvider : IIdleTimeProvider
{
    public TimeSpan GetIdleDuration()
    {
        var info = new NativeMethods.LASTINPUTINFO
        {
            cbSize = (uint)Marshal.SizeOf<NativeMethods.LASTINPUTINFO>(),
        };

        if (!NativeMethods.GetLastInputInfo(ref info))
        {
            return TimeSpan.Zero;
        }

        uint currentTickCount = unchecked((uint)Environment.TickCount);
        uint idleTicks = unchecked(currentTickCount - info.dwTime);
        return TimeSpan.FromMilliseconds(idleTicks);
    }
}
