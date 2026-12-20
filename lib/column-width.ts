export const NAME_WIDTH_DEFAULT = 320;
export const NAME_WIDTH_MIN = 180;
export const NAME_WIDTH_MAX = 720;
export const COLUMN_WIDTH_MIN = 64;
export const COLUMN_WIDTH_MAX = 480;

export type ColumnWidths = Record<string, number>;

const COLUMN_WIDTH: Record<string, number> = {
  space: 180,
  project: 180,
  start: 92,
  end: 92,
  days: 64,
  workdays: 88,
  wdspent: 88,
  status: 112,
  priority: 110,
  urgent: 148,
  important: 148,
  tags: 150,
  assignees: 140,
  estimate: 90,
  overdue: 88,
};

export function clampNameWidth(value: number) {
  if (!Number.isFinite(value)) return NAME_WIDTH_DEFAULT;
  return Math.min(NAME_WIDTH_MAX, Math.max(NAME_WIDTH_MIN, Math.round(value)));
}

export function defaultColumnWidth(key: string) {
  if (key === "name") return NAME_WIDTH_DEFAULT;
  return COLUMN_WIDTH[key] ?? 140;
}

export function clampColumnWidth(key: string, value: number) {
  if (key === "name") return clampNameWidth(value);
  if (!Number.isFinite(value)) return defaultColumnWidth(key);
  return Math.min(COLUMN_WIDTH_MAX, Math.max(COLUMN_WIDTH_MIN, Math.round(value)));
}

export function columnWidth(key: string, nameWidth: number, widths: ColumnWidths = {}, fitted: ColumnWidths = {}) {
  if (widths[key] != null) return clampColumnWidth(key, widths[key]);
  if (fitted[key] != null) return clampColumnWidth(key, fitted[key]);
  if (key === "name") return clampNameWidth(nameWidth);
  return defaultColumnWidth(key);
}

export function isFitContentColumn(key: string) {
  return key === "space" || key === "project" || key === "assignees";
}

const CELL_FONT = '14px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
const HEADER_FONT = '500 12px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';

export function measureTextWidth(text: string, font: string) {
  if (typeof document === "undefined") return text.length * 8;
  const canvas = measureTextWidth.canvas ?? (measureTextWidth.canvas = document.createElement("canvas"));
  const context = canvas.getContext("2d");
  if (!context) return text.length * 8;
  context.font = font;
  return context.measureText(text).width;
}
measureTextWidth.canvas = null as HTMLCanvasElement | null;

export function contentColumnWidth(
  key: string,
  header: string,
  values: string[],
  measure: (text: string, font: string) => number = measureTextWidth,
) {
  const pad = (key === "space" || key === "project" || key === "name" ? 16 : 8) + 10;
  let widest = measure(header, HEADER_FONT);
  for (const value of values) {
    if (!value) continue;
    widest = Math.max(widest, measure(value, CELL_FONT));
  }
  return clampColumnWidth(key, widest + pad);
}

export function fitContentWidths(
  columns: string[],
  labels: Record<string, string>,
  valuesFor: (key: string) => string[],
  stored: ColumnWidths = {},
) {
  const fitted: ColumnWidths = {};
  for (const key of columns) {
    if (!isFitContentColumn(key) || stored[key] != null) continue;
    fitted[key] = contentColumnWidth(key, labels[key] ?? key.replace(/^cf:/, ""), valuesFor(key));
  }
  return fitted;
}
