import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Date formatting is split in two on purpose.
 *
 * The `utc*` variants are deterministic — same string on the server and on the
 * client's first render — so hydration never mismatches. The `local*` variants
 * use the viewer's locale and timezone and are only ever called after mount.
 * The <Time> component in components/ui/time.tsx swaps between them.
 */

const DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  year: "numeric",
};

const DATETIME_OPTIONS: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
};

export function utcDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", { ...DATE_OPTIONS, timeZone: "UTC" });
}

export function localDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(undefined, DATE_OPTIONS);
}

export function utcDateTime(value: string | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", { ...DATETIME_OPTIONS, timeZone: "UTC" });
}

export function localDateTime(value: string | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleString(undefined, DATETIME_OPTIONS);
}

/** Today as YYYY-MM-DD in UTC — deterministic across server and client. */
/** Today as YYYY-MM-DD in UTC — deterministic across server and client. */
export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

/** Days between a YYYY-MM-DD due date and today, both read in UTC. */
function daysUntil(dateOnly: string) {
  const due = Date.parse(`${dateOnly}T00:00:00Z`);
  const today = Date.parse(`${todayISO()}T00:00:00Z`);
  return Math.round((due - today) / 86_400_000);
}

export function relativeDay(dateOnly: string | null | undefined) {
  if (!dateOnly) return "No due date";
  const days = daysUntil(dateOnly);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  if (days < 0) return `${Math.abs(days)} days overdue`;
  return `In ${days} days`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
