export const PLAN_STATUSES = ["to do", "in progress", "completed", "blocked", "canceled"] as const;

export type StatusPaint = { status: string; label: string; color: string };

export function statusPaint(status: string | null, fallback?: string | null): StatusPaint {
  const key = (status ?? "").trim().toLowerCase();
  if (key === "to do") return { status: "to do", label: "TO DO", color: "#a8a29e" };
  if (key === "in progress") return { status: "in progress", label: "IN PROGRESS", color: "#2563eb" };
  if (key === "complete" || key === "completed") return { status: "completed", label: "COMPLETED", color: "#059669" };
  if (key === "blocked") return { status: "blocked", label: "BLOCKED", color: "#dc2626" };
  if (key === "canceled" || key === "cancelled") return { status: "canceled", label: "CANCELED", color: "#737373" };
  const label = (status ?? "").trim();
  return { status: key, label: label.toUpperCase(), color: fallback || "#a8a29e" };
}

export function isCompletedStatus(status: string | null) {
  const key = (status ?? "").trim().toLowerCase();
  return key === "complete" || key === "completed";
}

export function isCanceledStatus(status: string | null) {
  const key = (status ?? "").trim().toLowerCase();
  return key === "canceled" || key === "cancelled";
}

export function hasStartedStatus(status: string | null) {
  const key = (status ?? "").trim().toLowerCase();
  return key === "in progress" || key === "blocked" || isCompletedStatus(status);
}
