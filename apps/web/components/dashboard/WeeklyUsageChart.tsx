"use client";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatDuration } from "@/lib/utils";

export interface DailySeriesPoint {
  date: string;
  activeSeconds: number;
  idleSeconds: number;
}

export function WeeklyUsageChart({
  series,
  title = "Weekly Screen Time",
  description = "Active vs idle minutes per day",
}: {
  series: DailySeriesPoint[];
  title?: string;
  description?: string;
}) {
  const chartData = series.map((pt) => ({
    date: pt.date.slice(5),
    activeMinutes: Math.round(pt.activeSeconds / 60),
    idleMinutes: Math.round(pt.idleSeconds / 60),
    activeSeconds: pt.activeSeconds,
    idleSeconds: pt.idleSeconds,
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {chartData.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-xs text-[var(--muted-foreground)]">
            No report series available.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="activeFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} unit="m" />
                <Tooltip
                  formatter={(value, name, item) => {
                    if (name === "activeMinutes") {
                      return [
                        formatDuration(item?.payload?.activeSeconds ?? 0),
                        "Active Screen Time",
                      ];
                    }
                    return [
                      formatDuration(item?.payload?.idleSeconds ?? 0),
                      "Idle Time",
                    ];
                  }}
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid var(--border)",
                    backgroundColor: "var(--card)",
                    color: "var(--foreground)",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="activeMinutes"
                  stroke="#2563eb"
                  strokeWidth={2}
                  fill="url(#activeFill)"
                />
                <Area
                  type="monotone"
                  dataKey="idleMinutes"
                  stroke="#94a3b8"
                  strokeWidth={1.5}
                  fill="transparent"
                  strokeDasharray="4 4"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
