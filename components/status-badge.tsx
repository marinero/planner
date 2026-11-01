import { statusPaint } from "@/lib/status";

export function StatusBadge({ status, color }: { status: string | null; color?: string | null }) {
  const paint = statusPaint(status, color);
  if (!paint.label) return null;
  return (
    <span className="inline-flex rounded px-2 py-0.5 text-[11px] font-semibold leading-4 text-white" style={{ background: paint.color }}>
      {paint.label}
    </span>
  );
}
