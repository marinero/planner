export function shiftDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function daysBetween(start: string, end: string): number {
  const [ay, am, ad] = start.split("-").map(Number);
  const [by, bm, bd] = end.split("-").map(Number);
  const ms = Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad);
  return Math.round(ms / 86_400_000);
}

export function durationDays(startDate: string | null, endDate: string | null): number | null {
  const start = startDate || endDate;
  const end = endDate || startDate;
  if (!start || !end) return null;
  const from = start <= end ? start : end;
  const to = start <= end ? end : start;
  return daysBetween(from, to) + 1;
}

export function formatDays(startDate: string | null, endDate: string | null): string {
  const days = durationDays(startDate, endDate);
  return days == null ? "" : String(days);
}

function utcWeekday(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function durationWorkDays(startDate: string | null, endDate: string | null): number | null {
  const start = startDate || endDate;
  const end = endDate || startDate;
  if (!start || !end) return null;
  const from = start <= end ? start : end;
  const to = start <= end ? end : start;
  let count = 0;
  for (let iso = from; iso <= to; iso = shiftDate(iso, 1)) {
    const weekday = utcWeekday(iso);
    if (weekday !== 0 && weekday !== 6) count += 1;
  }
  return count;
}

export function formatWorkDays(startDate: string | null, endDate: string | null): string {
  const days = durationWorkDays(startDate, endDate);
  return days == null ? "" : String(days);
}

export function formatRu(iso: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

export function monthStart(iso: string): string {
  return `${iso.slice(0, 8)}01`;
}

export function monthEnd(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${iso.slice(0, 8)}${String(last).padStart(2, "0")}`;
}

export function datesForKind(
  kind: "task" | "milestone",
  startDate: string | null,
  endDate: string | null,
): { startDate: string | null; endDate: string | null } {
  if (kind === "milestone") {
    const point = endDate || startDate;
    return { startDate: point, endDate: point };
  }
  return { startDate: startDate || endDate, endDate: endDate || startDate };
}

export function datesAfterPick(
  row: { kind: "task" | "milestone"; startDate: string | null; endDate: string | null; children: unknown[] },
  key: "start" | "end",
  iso: string | null,
): { startDate: string | null; endDate: string | null } | null {
  if (row.children.length > 0) return null;
  if (row.kind === "milestone") return { startDate: iso, endDate: iso };
  let startDate = key === "start" ? iso : row.startDate;
  let endDate = key === "end" ? iso : row.endDate;
  if (startDate && endDate && startDate > endDate) {
    if (key === "start") endDate = startDate;
    else startDate = endDate;
  }
  return { startDate, endDate };
}

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const MONTHS = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

export function monthLabel(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

export function formatMinutes(minutes: number | null): string {
  if (minutes == null) return "";
  const hours = Math.round(minutes / 60);
  return `${hours} ч`;
}
