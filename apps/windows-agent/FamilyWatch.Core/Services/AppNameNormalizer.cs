using FamilyWatch.Core.Models;

namespace FamilyWatch.Core.Services;

public static class AppNameNormalizer
{
    private static readonly Dictionary<string, string> KnownApps = new(StringComparer.OrdinalIgnoreCase)
    {
        ["chrome"] = "Google Chrome",
        ["chrome.exe"] = "Google Chrome",
        ["msedge"] = "Microsoft Edge",
        ["msedge.exe"] = "Microsoft Edge",
        ["firefox"] = "Mozilla Firefox",
        ["firefox.exe"] = "Mozilla Firefox",
        ["brave"] = "Brave Browser",
        ["brave.exe"] = "Brave Browser",
        ["code"] = "Visual Studio Code",
        ["code.exe"] = "Visual Studio Code",
        ["devenv"] = "Visual Studio",
        ["devenv.exe"] = "Visual Studio",
        ["minecraft.windows"] = "Minecraft",
        ["minecraft.windows.exe"] = "Minecraft",
        ["minecraftlauncher"] = "Minecraft Launcher",
        ["minecraftlauncher.exe"] = "Minecraft Launcher",
        ["javaw"] = "Minecraft (Java)",
        ["javaw.exe"] = "Minecraft (Java)",
        ["robloxplayerbeta"] = "Roblox",
        ["robloxplayerbeta.exe"] = "Roblox",
        ["discord"] = "Discord",
        ["discord.exe"] = "Discord",
        ["spotify"] = "Spotify",
        ["spotify.exe"] = "Spotify",
        ["winword"] = "Microsoft Word",
        ["winword.exe"] = "Microsoft Word",
        ["excel"] = "Microsoft Excel",
        ["excel.exe"] = "Microsoft Excel",
        ["powerpnt"] = "Microsoft PowerPoint",
        ["powerpnt.exe"] = "Microsoft PowerPoint",
        ["explorer"] = "Windows Explorer",
        ["explorer.exe"] = "Windows Explorer",
        ["notepad"] = "Notepad",
        ["notepad.exe"] = "Notepad",
        ["windowsterminal"] = "Windows Terminal",
        ["windowsterminal.exe"] = "Windows Terminal",
    };

    private static readonly HashSet<string> BrowserExecutables = new(StringComparer.OrdinalIgnoreCase)
    {
        "chrome.exe",
        "msedge.exe",
        "firefox.exe",
        "brave.exe",
        "opera.exe",
        "vivaldi.exe",
    };

    private static readonly string[] BrowserTitleSuffixes =
    {
        " - Google Chrome",
        " - Microsoft\u200B Edge",
        " - Microsoft Edge",
        " \u2014 Mozilla Firefox",
        " - Mozilla Firefox",
        " - Brave",
        " - Opera",
        " - Vivaldi",
    };

    public static bool IsBrowserExecutable(string? executableName)
    {
        if (string.IsNullOrWhiteSpace(executableName)) return false;
        return BrowserExecutables.Contains(Path.GetFileName(executableName.Trim()));
    }

    public static string? CleanBrowserTitle(string? rawTitle)
    {
        if (string.IsNullOrWhiteSpace(rawTitle)) return null;
        var title = rawTitle.Trim();
        foreach (var suffix in BrowserTitleSuffixes)
        {
            if (title.EndsWith(suffix, StringComparison.OrdinalIgnoreCase))
            {
                title = title[..^suffix.Length].Trim();
                break;
            }
        }
        if (string.IsNullOrWhiteSpace(title)) return null;
        return title.Length > 240 ? title[..240] : title;
    }

    public static ForegroundAppInfo Normalize(
        string processName,
        string? executableFileName = null,
        string? rawBrowserTitle = null)
    {
        var cleanProc = (processName ?? string.Empty).Trim();
        if (cleanProc.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
        {
            cleanProc = cleanProc[..^4];
        }
        if (string.IsNullOrWhiteSpace(cleanProc))
        {
            cleanProc = "unknown";
        }

        var exeName = !string.IsNullOrWhiteSpace(executableFileName)
            ? Path.GetFileName(executableFileName.Trim())
            : $"{cleanProc}.exe";

        var pageTitle = IsBrowserExecutable(exeName)
            ? CleanBrowserTitle(rawBrowserTitle)
            : null;

        if (KnownApps.TryGetValue(exeName, out var friendly) ||
            KnownApps.TryGetValue(cleanProc, out friendly))
        {
            return new ForegroundAppInfo(friendly, cleanProc, exeName, pageTitle);
        }

        var display = char.ToUpperInvariant(cleanProc[0]) + cleanProc[1..];
        return new ForegroundAppInfo(display, cleanProc, exeName, pageTitle);
    }
}
