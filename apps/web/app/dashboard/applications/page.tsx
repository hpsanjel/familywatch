"use client";

import { useEffect, useState, useCallback } from "react";
import { AppWindow } from "lucide-react";
import {
  ApplicationUsageList,
  type AppUsageRow,
} from "@/components/dashboard/ApplicationUsageList";
import {
  DateRangeSelector,
  type DateRangePreset,
} from "@/components/dashboard/DateRangeSelector";
import { LoadingSkeleton } from "@/components/dashboard/LoadingSkeleton";
import { ErrorState } from "@/components/dashboard/ErrorState";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { formatDuration } from "@/lib/utils";
import type { DeviceSummaryItem } from "@/components/dashboard/DeviceCard";

interface AppsReportData {
  startDate: string;
  endDate: string;
  totalActiveSeconds: number;
  totalApplications: number;
  page: number;
  totalPages: number;
  applications: AppUsageRow[];
}

export default function ApplicationsPage() {
  const [range, setRange] = useState<DateRangePreset>("today");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [deviceId, setDeviceId] = useState("all");
  const [sortBy, setSortBy] = useState("duration");
  const [page, setPage] = useState(1);

  const [devices, setDevices] = useState<DeviceSummaryItem[]>([]);
  const [report, setReport] = useState<AppsReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<{ devices: DeviceSummaryItem[] }>("/api/devices")
      .then((res) => setDevices(res.devices))
      .catch(() => {});
  }, []);

  const buildParams = useCallback(() => {
    const params = new URLSearchParams({
      range,
      sortBy,
      page: String(page),
      limit: "15",
    });
    if (deviceId !== "all") params.set("deviceId", deviceId);
    if (range === "custom") {
      params.set("startDate", customStart);
      params.set("endDate", customEnd);
    }
    return params;
  }, [range, customStart, customEnd, deviceId, sortBy, page]);

  const loadApplications = useCallback(async () => {
    if (range === "custom" && (!customStart || !customEnd)) return;
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<AppsReportData>(
        `/api/reports/applications?${buildParams().toString()}`
      );
      setReport(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load applications."
      );
    } finally {
      setLoading(false);
    }
  }, [range, customStart, customEnd, buildParams]);

  useEffect(() => {
    if (range === "custom" && (!customStart || !customEnd)) return;
    let active = true;
    apiFetch<AppsReportData>(
      `/api/reports/applications?${buildParams().toString()}`
    )
      .then((res) => {
        if (active) {
          setReport(res);
          setError("");
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load applications."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range, customStart, customEnd, buildParams]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Application Usage</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          Inspect foreground application duration and share of active time
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <DateRangeSelector
          value={range}
          onChange={(next) => {
            setRange(next);
            setPage(1);
          }}
          customStart={customStart}
          customEnd={customEnd}
          onCustomStartChange={setCustomStart}
          onCustomEndChange={setCustomEnd}
        />

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={deviceId}
            onChange={(e) => {
              setDeviceId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-xs"
            aria-label="Filter by device"
          >
            <option value="all">All Devices</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.deviceName}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="h-9 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-xs"
            aria-label="Sort applications"
          >
            <option value="duration">Sort: Usage Duration</option>
            <option value="sessions">Sort: Sessions</option>
            <option value="name">Sort: App Name</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton cards={2} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadApplications} />
      ) : !report || report.applications.length === 0 ? (
        <EmptyState
          icon={AppWindow}
          title="No application usage found"
          description="Try selecting a broader date range or confirm your Windows Agent has synced activity."
        />
      ) : (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>
                Applications ({report.totalApplications})
              </CardTitle>
              <CardDescription>
                {report.startDate} to {report.endDate} · Total active time:{" "}
                {formatDuration(report.totalActiveSeconds)}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <ApplicationUsageList items={report.applications} />

            {report.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[var(--border)] pt-4 text-xs">
                <span className="text-[var(--muted-foreground)]">
                  Page {report.page} of {report.totalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= report.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
