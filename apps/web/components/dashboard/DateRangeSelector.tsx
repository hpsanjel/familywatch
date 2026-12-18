"use client";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type DateRangePreset = "today" | "yesterday" | "7d" | "30d" | "custom";

const PRESETS: { value: DateRangePreset; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "custom", label: "Custom" },
];

export function DateRangeSelector({
  value,
  onChange,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
}: {
  value: DateRangePreset;
  onChange: (next: DateRangePreset) => void;
  customStart?: string;
  customEnd?: string;
  onCustomStartChange?: (val: string) => void;
  onCustomEndChange?: (val: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex flex-wrap rounded-lg border border-[var(--border)] bg-[var(--card)] p-1">
        {PRESETS.map((preset) => (
          <button
            key={preset.value}
            type="button"
            onClick={() => onChange(preset.value)}
            className={cn(
              "rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
              value === preset.value
                ? "bg-blue-600 text-white"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            {preset.label}
          </button>
        ))}
      </div>
      {value === "custom" && (
        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={customStart ?? ""}
            onChange={(e) => onCustomStartChange?.(e.target.value)}
            className="h-8 w-36 text-xs"
          />
          <span className="text-xs text-[var(--muted-foreground)]">to</span>
          <Input
            type="date"
            value={customEnd ?? ""}
            onChange={(e) => onCustomEndChange?.(e.target.value)}
            className="h-8 w-36 text-xs"
          />
        </div>
      )}
    </div>
  );
}
