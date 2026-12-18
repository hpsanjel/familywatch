"use client";

import { useEffect, useState, useCallback } from "react";
import { BarChart3, Clock, Coffee, TrendingUp } from "lucide-react";
import {
  DateRangeSelector,
  type DateRangePreset,
} from "@/components/dashboard/DateRangeSelector";
import {
  WeeklyUsageChart,
  type DailySeriesPoint,
} from "@/components/dashboard/WeeklyUsageChart";
import { UsageBarChart } from "@/components/dashboard/UsageBarChart";
import {
  ApplicationUsageList,
  type AppUsageRow,
} from "@/components/dashboard/ApplicationUsageList";
import { StatCard } from "@/components/dashboard/StatCard";
import { LoadingSkeleton } from "@/components/dashboard/LoadingSkeleton";
import { ErrorState } from "@/components/dashboard/ErrorState";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiFetch } from "@/lib/api-client";
import { formatDuration } from "@/lib/utils";
import type { DeviceSummaryItem } from "@/components/dashboard/DeviceCard";

interface RangeReportResponse {
  startDate: string;
  endDate: string;
  timezone: string;
  totalActiveSeconds: number;
  totalIdleSeconds: number;
  averageDailyActiveSeconds: number;
  dailySeries: DailySeriesPoint[];
  topApplications: AppUsageRow[];
}

export default function ReportsPage() {
  const [range, setRange] = useState<DateRangePreset>("7d");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [deviceId, setDeviceId] = useState("all");
  const [devices, setDevices] = useState<DeviceSummaryItem[]>([]);
  const [report, setReport] = useState<RangeReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<{ devices: DeviceSummaryItem[] }>("/api/devices")
      .then((res) => setDevices(res.devices))
      .catch(() => {});
  }, []);

  const buildParams = useCallback(() => {
    const params = new URLSearchParams({ range });
    if (deviceId !== "all") params.set("deviceId", deviceId);
    if (range === "custom") {
      params.set("startDate", customStart);
      params.set("endDate", customEnd);
    }
    return params;
  }, [range, customStart, customEnd, deviceId]);

  const loadReport = useCallback(async () => {
    if (range === "custom" && (!customStart || !customEnd)) return;
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<RangeReportResponse>(
        `/api/reports/weekly?${buildParams().toString()}`
      );
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load report.");
    } finally {
      setLoading(false);
    }
  }, [range, customStart, customEnd, buildParams]);

  useEffect(() => {
    if (range === "custom" && (!customStart || !customEnd)) return;
    let active = true;
    apiFetch<RangeReportResponse>(
      `/api/reports/weekly?${buildParams().toString()}`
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
            err instanceof Error ? err.message : "Failed to load report."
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
        <h1 className="text-2xl font-bold tracking-tight">Activity Reports</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          Daily and weekly screen-time trends aggregated in{" "}
          {report?.timezone || "your timezone"}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <DateRangeSelector
          value={range}
          onChange={setRange}
          customStart={customStart}
          customEnd={customEnd}
          onCustomStartChange={setCustomStart}
          onCustomEndChange={setCustomEnd}
        />

        <select
          value={deviceId}
          onChange={(e) => setDeviceId(e.target.value)}
          className="h-9 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-xs"
          aria-label="Filter report by device"
        >
          <option value="all">All Devices</option>
          {devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.deviceName}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSkeleton cards={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadReport} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              title="Total Active Screen Time"
              value={formatDuration(report?.totalActiveSeconds ?? 0)}
              subtitle={`${report?.startDate} → ${report?.endDate}`}
              icon={Clock}
            />
            <StatCard
              title="Daily Average"
              value={formatDuration(report?.averageDailyActiveSeconds ?? 0)}
              subtitle={`${report?.dailySeries.length ?? 0} day window`}
              icon={TrendingUp}
            />
            <StatCard
              title="Total Idle Time"
              value={formatDuration(report?.totalIdleSeconds ?? 0)}
              subtitle="Excluded from active usage"
              icon={Coffee}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <WeeklyUsageChart
              series={report?.dailySeries ?? []}
              title="Usage Trend"
              description="Daily active and idle minutes"
            />
            <UsageBarChart
              data={report?.topApplications ?? []}
              title="Application Share"
              description="Most used applications in selected range"
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-blue-600" />
                Detailed Application Breakdown
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ApplicationUsageList items={report?.topApplications ?? []} />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
