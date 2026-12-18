"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import {
  MapPin,
  RefreshCw,
  Battery,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DeviceStatusBadge } from "@/components/dashboard/DeviceStatusBadge";
import { LoadingSkeleton } from "@/components/dashboard/LoadingSkeleton";
import { ErrorState } from "@/components/dashboard/ErrorState";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { apiFetch } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/utils";
import type { DeviceStatus } from "@familywatch/shared-types";

const FamilyLocationMap = dynamic(
  () =>
    import("@/components/dashboard/FamilyLocationMap").then(
      (mod) => mod.FamilyLocationMap
    ),
  { ssr: false }
);

interface LocationDevice {
  id: string;
  deviceName: string;
  operatingSystem: string;
  status: DeviceStatus;
  lastSeen: string | null;
  lastLocation: {
    latitude: number;
    longitude: number;
    accuracyMeters: number | null;
    batteryPercent: number | null;
    provider: string;
    recordedAt: string;
  } | null;
}

interface LocationHistoryItem {
  id: string;
  deviceId: string;
  deviceName: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  batteryPercent: number | null;
  provider: string;
  recordedAt: string;
}

export default function FamilyLocationPage() {
  const [devices, setDevices] = useState<LocationDevice[]>([]);
  const [history, setHistory] = useState<LocationHistoryItem[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchLocations = useCallback(async (devId: string) => {
    const query = devId !== "all" ? `?deviceId=${devId}` : "";
    return apiFetch<{
      devices: LocationDevice[];
      history: LocationHistoryItem[];
    }>(`/api/location${query}`);
  }, []);

  const loadLocations = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchLocations(selectedDeviceId);
      setDevices(res.devices);
      setHistory(res.history);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load family locations."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchLocations, selectedDeviceId]);

  useEffect(() => {
    let active = true;
    fetchLocations(selectedDeviceId)
      .then((res) => {
        if (!active) return;
        setDevices(res.devices);
        setHistory(res.history);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load family locations."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchLocations, selectedDeviceId]);

  if (loading) return <LoadingSkeleton cards={2} />;
  if (error) return <ErrorState message={error} onRetry={loadLocations} />;

  const devicesWithLocations = devices.filter((d) => d.lastLocation !== null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Family Map</h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Consented family device locations via OpenStreetMap
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedDeviceId}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            className="h-9 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-xs"
            aria-label="Filter by family device"
          >
            <option value="all">All Devices</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.deviceName}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={loadLocations}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <p>
          <strong>Consent &amp; Transparency:</strong> Location updates appear
          only for devices where the family member has explicitly enabled
          location sharing in the FamilyWatch Android or Windows Agent.
        </p>
      </div>

      {devicesWithLocations.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No location updates yet"
          description="Install the FamilyWatch Android APK on a family phone, pair it, and enable Consented Location Sharing to view live locations here."
        />
      ) : (
        <>
          <Card>
            <CardContent className="p-3">
              <FamilyLocationMap
                devices={devices}
                selectedDeviceId={
                  selectedDeviceId === "all" ? null : selectedDeviceId
                }
              />
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Family Devices</CardTitle>
                <CardDescription>Latest check-in coordinates</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {devices.map((dev) => (
                  <div
                    key={dev.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold">
                          {dev.deviceName}
                        </span>
                        <DeviceStatusBadge status={dev.status} />
                      </div>
                      {dev.lastLocation ? (
                        <p className="text-[var(--muted-foreground)]">
                          {dev.lastLocation.latitude.toFixed(5)},{" "}
                          {dev.lastLocation.longitude.toFixed(5)} · Updated{" "}
                          {formatRelativeTime(dev.lastLocation.recordedAt)}
                          {dev.lastLocation.batteryPercent !== null && (
                            <span className="ml-2 inline-flex items-center gap-0.5">
                              <Battery className="h-3 w-3" />
                              {dev.lastLocation.batteryPercent}%
                            </span>
                          )}
                        </p>
                      ) : (
                        <p className="text-[var(--muted-foreground)]">
                          Location sharing not enabled on this device
                        </p>
                      )}
                    </div>
                    {dev.lastLocation && (
                      <Button variant="outline" size="sm" asChild>
                        <a
                          href={`https://www.openstreetmap.org/?mlat=${dev.lastLocation.latitude}&mlon=${dev.lastLocation.longitude}#map=16/${dev.lastLocation.latitude}/${dev.lastLocation.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Map
                        </a>
                      </Button>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recent Location Trail</CardTitle>
                <CardDescription>Last 40 location check-ins</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {item.deviceName}
                        </p>
                        <p className="text-[var(--muted-foreground)]">
                          {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}{" "}
                          · {item.provider.toUpperCase()}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-[var(--muted-foreground)]">
                        {formatRelativeTime(item.recordedAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
