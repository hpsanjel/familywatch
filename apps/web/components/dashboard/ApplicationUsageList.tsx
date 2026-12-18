import { AppWindow } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { formatDuration } from "@/lib/utils";

export interface AppUsageRow {
  appName: string;
  processName: string;
  executableName: string;
  durationSeconds: number;
  percentage?: number;
  sessionCount?: number;
}

export function ApplicationUsageList({
  items,
}: {
  items: AppUsageRow[];
}) {
  if (items.length === 0) {
    return (
      <p className="py-8 text-center text-xs text-[var(--muted-foreground)]">
        No application usage recorded in this period.
      </p>
    );
  }

  return (
    <div className="space-y-3.5">
      {items.map((item) => {
        const pct = item.percentage ?? 0;
        return (
          <div key={item.executableName} className="space-y-1.5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-600/10 text-blue-600 dark:text-blue-400">
                  <AppWindow className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-medium leading-none">
                    {item.appName}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--muted-foreground)]">
                    {item.executableName}
                    {item.sessionCount ? ` · ${item.sessionCount} sessions` : ""}
                  </p>
                </div>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <span className="text-sm font-semibold">
                  {formatDuration(item.durationSeconds)}
                </span>
                <span className="ml-2 text-xs text-[var(--muted-foreground)]">
                  {pct}%
                </span>
              </div>
            </div>
            <Progress value={pct} />
          </div>
        );
      })}
    </div>
  );
}
