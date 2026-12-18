"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import {
  ScreenTimeLimitForm,
  type RuleFormValues,
} from "@/components/dashboard/ScreenTimeLimitForm";
import { LoadingSkeleton } from "@/components/dashboard/LoadingSkeleton";
import { ErrorState } from "@/components/dashboard/ErrorState";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import type { DeviceSummaryItem } from "@/components/dashboard/DeviceCard";

interface ApiRule extends RuleFormValues {
  id: string;
}

export default function RulesPage() {
  const [forms, setForms] = useState<RuleFormValues[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchRules = useCallback(async () => {
    const [devRes, ruleRes] = await Promise.all([
      apiFetch<{ devices: DeviceSummaryItem[] }>("/api/devices"),
      apiFetch<{ rules: ApiRule[] }>("/api/rules"),
    ]);
    const ruleByDevice = new Map(ruleRes.rules.map((r) => [r.deviceId, r]));
    return devRes.devices.map((device) => {
      const existing = ruleByDevice.get(device.id);
      if (existing) return existing;
      return {
        deviceId: device.id,
        deviceName: device.deviceName,
        dailyScreenTimeLimitSeconds: 7200,
        warningThresholdPercent: 80,
        notificationsEnabled: true,
        allowedSchedule: {
          enabled: false,
          startHour: 7,
          startMinute: 0,
          endHour: 21,
          endMinute: 0,
          daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        },
      };
    });
  }, []);

  const loadRules = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const merged = await fetchRules();
      setForms(merged);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load screen-time rules."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchRules]);

  useEffect(() => {
    let active = true;
    fetchRules()
      .then((merged) => {
        if (active) setForms(merged);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load screen-time rules."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchRules]);

  if (loading) return <LoadingSkeleton cards={2} />;
  if (error) return <ErrorState message={error} onRetry={loadRules} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Screen Time Rules</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          Set daily limits, warning thresholds, and allowed schedules per device
        </p>
      </div>

      {forms.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="Pair a device to configure rules"
          description="Screen-time limits and schedules apply individually to each paired Windows laptop."
          action={
            <Button asChild>
              <Link href="/dashboard/devices">Go to Devices</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {forms.map((rule) => (
            <ScreenTimeLimitForm
              key={rule.deviceId}
              initialRule={rule}
              onSaved={loadRules}
            />
          ))}
        </div>
      )}
    </div>
  );
}
