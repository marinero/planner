"use client";

import { clampNameWidth } from "@/lib/column-width";

export function NameResizeHandle({
  width,
  onWidth,
  className,
  style,
}: {
  width: number;
  onWidth: (width: number) => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  function begin(event: React.PointerEvent<HTMLSpanElement>) {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const start = width;
    function move(next: PointerEvent) {
      onWidth(clampNameWidth(start + next.clientX - startX));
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
      aria-label="Ширина колонки Название"
      title="Ширина колонки Название"
      onPointerDown={begin}
      className={className}
      style={style}
    />
  );
}
