"use client";

import { clampColumnWidth, clampNameWidth } from "@/lib/column-width";

export function NameResizeHandle({
  width,
  onWidth,
  className,
  style,
  column = "name",
  label,
}: {
  width: number;
  onWidth: (width: number) => void;
  className?: string;
  style?: React.CSSProperties;
  column?: string;
  label?: string;
}) {
  const title = label ?? (column === "name" ? "Название" : column);

  function begin(event: React.PointerEvent<HTMLSpanElement>) {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const start = width;
    function move(next: PointerEvent) {
      const raw = start + next.clientX - startX;
      onWidth(column === "name" ? clampNameWidth(raw) : clampColumnWidth(column, raw));
    }
    function end() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
  }

  return (
    <span
      role="separator"
      aria-orientation="vertical"
      aria-label={`Ширина колонки ${title}`}
      title={`Ширина колонки ${title}`}
      onPointerDown={begin}
      className={className}
      style={style}
    />
  );
}
