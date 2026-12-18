import type { AllowedSchedule } from "@familywatch/shared-types";

export function isValidTimeZone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function formatDateInTimezone(date: Date, timeZone = "UTC"): string {
  const tz = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function getTimePartsInTimezone(
  date: Date,
  timeZone = "UTC"
): { hour: number; minute: number; dayOfWeek: number } {
  const tz = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour12: false,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);

  const weekdayStr = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  let hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  if (hour === 24) hour = 0;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return {
    hour,
    minute,
    dayOfWeek: weekdayMap[weekdayStr] ?? 0,
  };
}

function getTimezoneOffsetMs(date: Date, timeZone: string): number {
  const tz = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const utcDate = new Date(date.toLocaleString("en-US", { timeZone: "UTC" }));
  const tzDate = new Date(date.toLocaleString("en-US", { timeZone: tz }));
  return tzDate.getTime() - utcDate.getTime();
}

export function getDayBoundsUtc(
  dateStr: string,
  timeZone = "UTC"
): { startUtc: Date; endUtc: Date } {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utcMidnight = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
  const startOffset = getTimezoneOffsetMs(utcMidnight, timeZone);
  const startUtc = new Date(utcMidnight.getTime() - startOffset);

  const nextUtcMidnight = new Date(Date.UTC(y, m - 1, d + 1, 0, 0, 0, 0));
  const endOffset = getTimezoneOffsetMs(nextUtcMidnight, timeZone);
  const endUtc = new Date(nextUtcMidnight.getTime() - endOffset);

  return { startUtc, endUtc };
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function enumerateDateRange(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= endDate && guard < 366) {
    dates.push(cursor);
    cursor = addDaysToDateStr(cursor, 1);
    guard++;
  }
  return dates;
}

export function resolveDateRange(
  range: string | null,
  timeZone = "UTC",
  customStart?: string | null,
  customEnd?: string | null
): { startDate: string; endDate: string; dates: string[] } {
  const today = formatDateInTimezone(new Date(), timeZone);

  if (range === "yesterday") {
    const yesterday = addDaysToDateStr(today, -1);
    return { startDate: yesterday, endDate: yesterday, dates: [yesterday] };
  }
  if (range === "7d") {
    const startDate = addDaysToDateStr(today, -6);
    return { startDate, endDate: today, dates: enumerateDateRange(startDate, today) };
  }
  if (range === "30d") {
    const startDate = addDaysToDateStr(today, -29);
    return { startDate, endDate: today, dates: enumerateDateRange(startDate, today) };
  }
  if (
    range === "custom" &&
    customStart &&
    customEnd &&
    /^\d{4}-\d{2}-\d{2}$/.test(customStart) &&
    /^\d{4}-\d{2}-\d{2}$/.test(customEnd) &&
    customStart <= customEnd
  ) {
    return {
      startDate: customStart,
      endDate: customEnd,
      dates: enumerateDateRange(customStart, customEnd),
    };
  }

  return { startDate: today, endDate: today, dates: [today] };
}

export function isWithinAllowedSchedule(
  date: Date,
  timeZone: string,
  schedule?: AllowedSchedule | null
): boolean {
  if (!schedule || !schedule.enabled) {
    return true;
  }

  const { hour, minute, dayOfWeek } = getTimePartsInTimezone(date, timeZone);
  if (
    Array.isArray(schedule.daysOfWeek) &&
    schedule.daysOfWeek.length > 0 &&
    !schedule.daysOfWeek.includes(dayOfWeek)
  ) {
    return false;
  }

  const currentMinutes = hour * 60 + minute;
  const startMinutes = schedule.startHour * 60 + schedule.startMinute;
  const endMinutes = schedule.endHour * 60 + schedule.endMinute;

  if (startMinutes <= endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
  }
  // Overnight window (e.g., 20:00 to 07:00)
  return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
}
