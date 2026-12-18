"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import type { AllowedSchedule } from "@familywatch/shared-types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { apiFetch } from "@/lib/api-client";

export interface RuleFormValues {
  id?: string;
  deviceId: string;
  deviceName: string;
  dailyScreenTimeLimitSeconds: number;
  warningThresholdPercent: number;
  notificationsEnabled: boolean;
  allowedSchedule: AllowedSchedule;
}

const DAYS = [
  { id: 0, label: "Sun" },
  { id: 1, label: "Mon" },
  { id: 2, label: "Tue" },
  { id: 3, label: "Wed" },
  { id: 4, label: "Thu" },
  { id: 5, label: "Fri" },
  { id: 6, label: "Sat" },
];

export function ScreenTimeLimitForm({
  initialRule,
  onSaved,
}: {
  initialRule: RuleFormValues;
  onSaved: () => void;
}) {
  const [limitMinutes, setLimitMinutes] = useState(
    Math.round(initialRule.dailyScreenTimeLimitSeconds / 60)
  );
  const [warningPercent, setWarningPercent] = useState(
    initialRule.warningThresholdPercent
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    initialRule.notificationsEnabled
  );
  const [scheduleEnabled, setScheduleEnabled] = useState(
    initialRule.allowedSchedule.enabled
  );
  const [startHour, setStartHour] = useState(
    initialRule.allowedSchedule.startHour
  );
  const [endHour, setEndHour] = useState(initialRule.allowedSchedule.endHour);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(
    initialRule.allowedSchedule.daysOfWeek
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function toggleDay(dayId: number) {
    setDaysOfWeek((prev) =>
      prev.includes(dayId)
        ? prev.filter((d) => d !== dayId)
        : [...prev, dayId].sort()
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const payload = {
        deviceId: initialRule.deviceId,
        dailyScreenTimeLimitSeconds: Math.max(5, limitMinutes) * 60,
        warningThresholdPercent: warningPercent,
        notificationsEnabled,
        allowedSchedule: {
          enabled: scheduleEnabled,
          startHour: Number(startHour),
          startMinute: 0,
          endHour: Number(endHour),
          endMinute: 0,
          daysOfWeek,
        },
      };

      if (initialRule.id) {
        await apiFetch(`/api/rules/${initialRule.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/api/rules", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      setMessage("Screen-time rules saved.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save rule.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{initialRule.deviceName}</CardTitle>
        <CardDescription>
          Configure daily screen-time limits, warning alerts, and allowed usage
          hours.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`limit-${initialRule.deviceId}`}>
                Daily Screen-Time Limit (minutes)
              </Label>
              <Input
                id={`limit-${initialRule.deviceId}`}
                type="number"
                min={5}
                max={1440}
                value={limitMinutes}
                onChange={(e) => setLimitMinutes(Number(e.target.value))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`warn-${initialRule.deviceId}`}>
                Warning Threshold (%)
              </Label>
              <Input
                id={`warn-${initialRule.deviceId}`}
                type="number"
                min={10}
                max={100}
                value={warningPercent}
                onChange={(e) => setWarningPercent(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[var(--border)] p-3.5">
            <div>
              <p className="text-sm font-medium">Parent Notifications</p>
              <p className="text-xs text-[var(--muted-foreground)]">
                Alert dashboard when warning threshold or daily limit is reached.
              </p>
            </div>
            <Switch
              checked={notificationsEnabled}
              onCheckedChange={setNotificationsEnabled}
            />
          </div>

          <div className="space-y-3 rounded-lg border border-[var(--border)] p-3.5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Allowed Usage Schedule</p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Notify when screen activity occurs outside these hours.
                </p>
              </div>
              <Switch
                checked={scheduleEnabled}
                onCheckedChange={setScheduleEnabled}
              />
            </div>

            {scheduleEnabled && (
              <div className="space-y-3 pt-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Start Hour (0–23)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={23}
                      value={startHour}
                      onChange={(e) => setStartHour(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>End Hour (0–23)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={23}
                      value={endHour}
                      onChange={(e) => setEndHour(Number(e.target.value))}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.map((day) => {
                    const active = daysOfWeek.includes(day.id);
                    return (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => toggleDay(day.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium border cursor-pointer ${
                          active
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-[var(--border)] text-[var(--muted-foreground)]"
                        }`}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-lg bg-blue-50/70 p-3 text-xs text-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <p>
              <strong>Advisory Limit Notice:</strong> FamilyWatch evaluates
              configured limits and schedules to notify parents and display
              remaining time in the Windows Agent. It does not silently force-close
              applications or block OS system processes.
            </p>
          </div>

          {message && <p className="text-xs text-emerald-600">{message}</p>}
          {error && <p className="text-xs text-red-600">{error}</p>}

          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Rule"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
