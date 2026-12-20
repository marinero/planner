import { describe, expect, it } from "vitest";
import { DEFAULT_GANTT_VIEW, parseGanttView } from "@/lib/gantt-view";

describe("parseGanttView", () => {
  it("returns defaults for empty or invalid storage", () => {
    expect(parseGanttView(null)).toEqual(DEFAULT_GANTT_VIEW);
    expect(parseGanttView("")).toEqual(DEFAULT_GANTT_VIEW);
    expect(parseGanttView("{")).toEqual(DEFAULT_GANTT_VIEW);
    expect(parseGanttView("[]")).toEqual(DEFAULT_GANTT_VIEW);
  });

  it("keeps a saved custom range for the project", () => {
    expect(parseGanttView(JSON.stringify({ zoom: "custom", customStart: "2025-03-01", customEnd: "2025-03-31" }))).toEqual({
      zoom: "custom",
      customStart: "2025-03-01",
      customEnd: "2025-03-31",
    });
  });

  it("drops unknown zoom values and broken dates", () => {
    expect(parseGanttView(JSON.stringify({ zoom: "week", customStart: "март", customEnd: "2025-03-31" }))).toEqual({
      zoom: "fit",
      customStart: null,
      customEnd: "2025-03-31",
    });
  });
});
