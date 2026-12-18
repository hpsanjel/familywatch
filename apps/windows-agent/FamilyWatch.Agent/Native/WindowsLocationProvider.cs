using System.Windows.Forms;
using FamilyWatch.Core.Abstractions;
using FamilyWatch.Core.Models;
using Windows.Devices.Geolocation;

namespace FamilyWatch.Agent.Native;

public sealed class WindowsLocationProvider : ILocationProvider
{
    public async Task<LocationCaptureResult> GetCurrentLocationAsync(CancellationToken ct = default)
    {
        try
        {
            var access = await Geolocator.RequestAccessAsync();
            if (access != GeolocationAccessStatus.Allowed)
            {
                return new LocationCaptureResult(
                    AccessDenied: true,
                    Ping: null,
                    Message: "Windows Location access is disabled. Enable Location in Windows Settings -> Privacy & security -> Location.");
            }

            var geolocator = new Geolocator
            {
                DesiredAccuracy = PositionAccuracy.Default,
            };

            var position = await geolocator.GetGeopositionAsync().AsTask(ct);
            var coord = position.Coordinate;

            int? batteryPercent = null;
            var power = SystemInformation.PowerStatus;
            if (power.BatteryChargeStatus != BatteryChargeStatus.NoSystemBattery &&
                power.BatteryLifePercent is >= 0f and <= 1f)
            {
                batteryPercent = (int)Math.Round(power.BatteryLifePercent * 100);
            }

            return new LocationCaptureResult(
                AccessDenied: false,
                Ping: new LocationPingRecord
                {
                    EventId = $"winloc-{Guid.NewGuid():N}",
                    Latitude = coord.Point.Position.Latitude,
                    Longitude = coord.Point.Position.Longitude,
                    AccuracyMeters = coord.Accuracy,
                    BatteryPercent = batteryPercent,
                    Provider = "windows",
                    RecordedAt = DateTimeOffset.UtcNow,
                });
        }
        catch (Exception ex)
        {
            return new LocationCaptureResult(
                AccessDenied: false,
                Ping: null,
                Message: ex.Message);
        }
    }
}
