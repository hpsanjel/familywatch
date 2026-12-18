import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accentClassName,
}: {
  title: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  accentClassName?: string;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[var(--muted-foreground)]">
              {title}
            </p>
            <p className="text-2xl font-semibold tracking-tight tabular-nums">
              {value}
            </p>
            {subtitle && (
              <p className="text-xs text-[var(--muted-foreground)]">
                {subtitle}
              </p>
            )}
          </div>
          <div
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400",
              accentClassName
            )}
          >
            <Icon className="h-4 w-4" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
