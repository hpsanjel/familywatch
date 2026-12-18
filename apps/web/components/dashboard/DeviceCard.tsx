"use client";

import { Laptop, RefreshCw, Trash2, Settings2 } from "lucide-react";
import type { DeviceStatus } from "@familywatch/shared-types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DeviceStatusBadge } from "./DeviceStatusBadge";
import { formatDuration, formatRelativeTime } from "@/lib/utils";

export interface DeviceSummaryItem {
  id: string;
  deviceName: string;
  operatingSystem: string;
  agentVersion: string;
  lastSeen: string | null;
  status: DeviceStatus;
  monitoringPaused: boolean;
  dailyScreenTimeLimitSeconds: number | null;
}

export function DeviceCard({
  device,
  onManage,
  onRevoke,
  onReregister,
}: {
  device: DeviceSummaryItem;
  onManage: (device: DeviceSummaryItem) => void;
  onRevoke: (device: DeviceSummaryItem) => void;
  onReregister: (device: DeviceSummaryItem) => void;
}) {
  return (
    <Card className="transition-colors hover:border-blue-500/40">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--muted)] text-[var(--foreground)]">
              <Laptop className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-semibold">{device.deviceName}</h4>
              <p className="text-xs text-[var(--muted-foreground)]">
                {device.operatingSystem} · Agent v{device.agentVersion}
              </p>
            </div>
          </div>
          <DeviceStatusBadge status={device.status} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-[var(--muted)]/60 p-3 text-xs">
          <div>
            <p className="text-[var(--muted-foreground)]">Last Sync</p>
            <p className="mt-0.5 font-medium">
              {formatRelativeTime(device.lastSeen)}
            </p>
          </div>
          <div>
            <p className="text-[var(--muted-foreground)]">Daily Limit</p>
            <p className="mt-0.5 font-medium">
              {device.dailyScreenTimeLimitSeconds
                ? formatDuration(device.dailyScreenTimeLimitSeconds)
                : "Not set"}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onManage(device)}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Manage
          </Button>
          {device.status === "revoked" ? (
            <Button size="sm" onClick={() => onReregister(device)}>
              <RefreshCw className="h-3.5 w-3.5" />
              Re-register
            </Button>
          ) : (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => onRevoke(device)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Revoke
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
