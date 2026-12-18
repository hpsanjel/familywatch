"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatDuration } from "@/lib/utils";
import type { AppUsageRow } from "./ApplicationUsageList";

export function UsageBarChart({
  data,
  title = "Top Applications",
  description = "Active foreground usage breakdown",
}: {
  data: AppUsageRow[];
  title?: string;
  description?: string;
}) {
  const chartData = data.slice(0, 7).map((item) => ({
    name: item.appName,
    minutes: Math.round(item.durationSeconds / 60),
    durationSeconds: item.durationSeconds,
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
            No usage data available yet.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11 }}
                  unit="m"
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={120}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip
                  formatter={(_value, _name, item) => [
                    formatDuration(item?.payload?.durationSeconds ?? 0),
                    "Active Time",
                  ]}
                  contentStyle={{
                    borderRadius: "8px",
                    border: "1px solid var(--border)",
                    backgroundColor: "var(--card)",
                    color: "var(--foreground)",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="minutes"
                  fill="#2563eb"
                  radius={[0, 6, 6, 0]}
                  barSize={20}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
