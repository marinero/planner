export const NAME_WIDTH_DEFAULT = 320;
export const NAME_WIDTH_MIN = 180;
export const NAME_WIDTH_MAX = 720;

const COLUMN_WIDTH: Record<string, number> = {
  space: 180,
  start: 92,
  end: 92,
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

export function columnWidth(key: string, nameWidth: number) {
  if (key === "name") return nameWidth;
  return COLUMN_WIDTH[key] ?? 140;
}
