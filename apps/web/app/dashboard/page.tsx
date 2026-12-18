"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Clock,
  Laptop,
  AppWindow,
  Timer,
  RefreshCw,
  ArrowRight,
} from "lucide-react";
import { StatCard } from "@/components/dashboard/StatCard";
import { UsageBarChart } from "@/components/dashboard/UsageBarChart";
import {
  WeeklyUsageChart,
  type DailySeriesPoint,
} from "@/components/dashboard/WeeklyUsageChart";
import {
  ActivityTimeline,
  type TimelineItem,
} from "@/components/dashboard/ActivityTimeline";
import { DeviceStatusBadge } from "@/components/dashboard/DeviceStatusBadge";
import { LoadingSkeleton } from "@/components/dashboard/LoadingSkeleton";
import { ErrorState } from "@/components/dashboard/ErrorState";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiFetch } from "@/lib/api-client";
import { formatDuration, formatRelativeTime } from "@/lib/utils";
import type { DeviceSummaryItem } from "@/components/dashboard/DeviceCard";
import type { AppUsageRow } from "@/components/dashboard/ApplicationUsageList";

interface WebPageRow {
  pageTitle: string;
  appName: string;
  durationSeconds: number;
  sessions: number;
}

interface DailyData {
  date: string;
  timezone: string;
  totalActiveSeconds: number;
  totalIdleSeconds: number;
  applicationBreakdown: AppUsageRow[];
  webPageBreakdown?: WebPageRow[];
  recentActivity: TimelineItem[];
  ruleStatus: {
    hasRule: boolean;
    dailyLimitSeconds: number | null;
    remainingSeconds: number | null;
    percentUsed: number;
    isLimitExceeded: boolean;
  };
}

interface WeeklyData {
  dailySeries: DailySeriesPoint[];
}

export default function DashboardOverviewPage() {
  const [devices, setDevices] = useState<DeviceSummaryItem[]>([]);
  const [daily, setDaily] = useState<DailyData | null>(null);
  const [weekly, setWeekly] = useState<WeeklyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchAll = useCallback(async () => {
    const [devRes, dailyRes, weeklyRes] = await Promise.all([
      apiFetch<{ devices: DeviceSummaryItem[] }>("/api/devices"),
      apiFetch<DailyData>("/api/reports/daily"),
      apiFetch<WeeklyData>("/api/reports/weekly?range=7d"),
    ]);
    return { devRes, dailyRes, weeklyRes };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { devRes, dailyRes, weeklyRes } = await fetchAll();
      setDevices(devRes.devices);
      setDaily(dailyRes);
      setWeekly(weeklyRes);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchAll]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then(({ devRes, dailyRes, weeklyRes }) => {
        if (!active) return;
        setDevices(devRes.devices);
        setDaily(dailyRes);
        setWeekly(weeklyRes);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load dashboard."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll]);

  // Auto-refresh Overview every 30s so newly synced device telemetry appears automatically
  useEffect(() => {
    const timer = setInterval(() => {
      fetchAll()
        .then(({ devRes, dailyRes, weeklyRes }) => {
          setDevices(devRes.devices);
          setDaily(dailyRes);
          setWeekly(weeklyRes);
        })
        .catch(() => {});
    }, 30_000);
    return () => clearInterval(timer);
  }, [fetchAll]);

  if (loading) return <LoadingSkeleton />;
  if (error) return <ErrorState message={error} onRetry={loadData} />;

  const onlineDevices = devices.filter((d) => d.status === "online");
  const primaryDevice = devices[0] ?? null;
  const topApp = daily?.applicationBreakdown[0] ?? null;
  const latestSyncDevice = devices
    .filter((d) => d.lastSeen)
    .sort(
      (a, b) =>
        new Date(b.lastSeen!).getTime() - new Date(a.lastSeen!).getTime()
    )[0];

  const remainingText = daily?.ruleStatus.hasRule
    ? daily.ruleStatus.isLimitExceeded
      ? "0m (Limit reached)"
      : formatDuration(daily.ruleStatus.remainingSeconds ?? 0)
    : "No limit set";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Overview</h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Today&apos;s screen time and activity summary ({daily?.timezone || "UTC"})
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadData}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Screen Time Today"
          value={formatDuration(daily?.totalActiveSeconds ?? 0)}
          subtitle={`Idle today: ${formatDuration(daily?.totalIdleSeconds ?? 0)}`}
          icon={Clock}
        />
        <StatCard
          title="Device Status"
          value={
            devices.length === 0
              ? "No Devices"
              : `${onlineDevices.length}/${devices.length} Online`
          }
          subtitle={
            latestSyncDevice
              ? `Last sync ${formatRelativeTime(latestSyncDevice.lastSeen)}`
              : "Pair a Windows laptop to start"
          }
          icon={Laptop}
        />
        <StatCard
          title="Most Used Application"
          value={topApp ? topApp.appName : "None yet"}
          subtitle={
            topApp
              ? `${formatDuration(topApp.durationSeconds)} (${topApp.percentage ?? 0}%)`
              : "Waiting for activity"
          }
          icon={AppWindow}
        />
        <StatCard
          title="Remaining Daily Screen Time"
          value={remainingText}
          subtitle={
            daily?.ruleStatus.hasRule
              ? `${daily.ruleStatus.percentUsed}% of daily limit used`
              : "Configure in Screen Time Rules"
          }
          icon={Timer}
        />
      </div>

      {devices.length === 0 ? (
        <EmptyState
          icon={Laptop}
          title="No Windows devices paired yet"
          description="Generate a pairing code on the Devices page and enter it in the FamilyWatch Windows Agent."
          action={
            <Button asChild>
              <Link href="/dashboard/devices">
                Pair Your First Device
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <UsageBarChart data={daily?.applicationBreakdown ?? []} />
            <WeeklyUsageChart series={weekly?.dailySeries ?? []} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-4">
              {daily?.webPageBreakdown && daily.webPageBreakdown.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Browser Watch &amp; Web Page Titles</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    {daily.webPageBreakdown.slice(0, 8).map((page) => (
                      <div
                        key={`${page.appName}-${page.pageTitle}`}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {page.pageTitle}
                          </p>
                          <p className="text-[var(--muted-foreground)]">
                            {page.appName} · {page.sessions} sessions
                          </p>
                        </div>
                        <span className="shrink-0 font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                          {formatDuration(page.durationSeconds)}
                        </span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
              <ActivityTimeline items={daily?.recentActivity ?? []} />
            </div>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Connected Devices</CardTitle>
                <Link
                  href="/dashboard/devices"
                  className="text-xs font-medium text-blue-600 hover:underline"
                >
                  Manage
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {devices.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-lg border border-[var(--border)] p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {d.deviceName}
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        Last sync: {formatRelativeTime(d.lastSeen)}
                      </p>
                    </div>
                    <DeviceStatusBadge status={d.status} />
                  </div>
                ))}
                {primaryDevice && (
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    Active monitoring requires the Windows Agent to be paired
                    and unpaused.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
