import { Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatDuration } from "@/lib/utils";

export interface TimelineItem {
  id: string;
  deviceName: string;
  appName: string;
  executableName: string;
  pageTitle?: string | null;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
}

export function ActivityTimeline({ items }: { items: TimelineItem[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent Activity</CardTitle>
        <CardDescription>
          Chronological foreground application sessions
        </CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="py-8 text-center text-xs text-[var(--muted-foreground)]">
            No recent sessions recorded for this day.
          </p>
        ) : (
          <div className="space-y-3">
            {items.slice(0, 10).map((item) => {
              const startLabel = new Intl.DateTimeFormat("en-US", {
                hour: "numeric",
                minute: "2-digit",
              }).format(new Date(item.startedAt));
              const endLabel = new Intl.DateTimeFormat("en-US", {
                hour: "numeric",
                minute: "2-digit",
              }).format(new Date(item.endedAt));

              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] px-3.5 py-2.5 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--muted)] text-[var(--muted-foreground)]">
                      <Clock className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {item.pageTitle
                          ? `${item.appName} — ${item.pageTitle}`
                          : item.appName}
                      </p>
                      <p className="truncate text-xs text-[var(--muted-foreground)]">
                        {item.deviceName} · {startLabel} – {endLabel}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                    {formatDuration(item.durationSeconds)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
