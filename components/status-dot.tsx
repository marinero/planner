import { isCompletedStatus, statusPaint } from "@/lib/status";

export function StatusDot({ status, color }: { status: string | null; color?: string | null }) {
  const paint = statusPaint(status, color);
  return (
    <span
      className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full"
      style={{ background: paint.label ? paint.color : "#e7e5e4" }}
      title={paint.label || "Без статуса"}
    >
      {isCompletedStatus(status) ? (
        <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" aria-hidden="true">
          <path d="M2.4 6.2 4.7 8.5 9.6 3.5" fill="none" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
    </span>
  );
}
