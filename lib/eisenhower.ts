export type MatrixQuadrant = "do" | "schedule" | "delegate" | "eliminate";

export const QUADRANTS: {
  id: MatrixQuadrant;
  urgent: boolean;
  important: boolean;
  title: string;
  urgentLabel: string;
  importantLabel: string;
}[] = [
  { id: "do", urgent: true, important: true, title: "Сделать", urgentLabel: "Срочная", importantLabel: "Важная" },
  { id: "schedule", urgent: false, important: true, title: "Запланировать", urgentLabel: "Не срочная", importantLabel: "Важная" },
  { id: "delegate", urgent: true, important: false, title: "Делегировать", urgentLabel: "Срочная", importantLabel: "Не важная" },
  { id: "eliminate", urgent: false, important: false, title: "Исключить", urgentLabel: "Не срочная", importantLabel: "Не важная" },
];

export function urgentLabel(value: boolean | null) {
  if (value == null) return "";
  return value ? "Срочная" : "Не срочная";
}

export function importantLabel(value: boolean | null) {
  if (value == null) return "";
  return value ? "Важная" : "Не важная";
}
