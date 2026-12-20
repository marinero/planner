export type GanttZoom = "fit" | "month" | "custom";

export type GanttView = {
  zoom: GanttZoom;
  customStart: string | null;
  customEnd: string | null;
};

export const DEFAULT_GANTT_VIEW: GanttView = {
  zoom: "fit",
  customStart: null,
  customEnd: null,
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function parseGanttView(raw: string | null): GanttView {
  if (!raw) return DEFAULT_GANTT_VIEW;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return DEFAULT_GANTT_VIEW;
    const value = parsed as Record<string, unknown>;
    const zoom = value.zoom === "month" || value.zoom === "custom" || value.zoom === "fit" ? value.zoom : "fit";
    return {
      zoom,
      customStart: isoDate(value.customStart),
      customEnd: isoDate(value.customEnd),
    };
  } catch {
    return DEFAULT_GANTT_VIEW;
  }
}

function isoDate(value: unknown): string | null {
  return typeof value === "string" && ISO_DATE.test(value) ? value : null;
}
