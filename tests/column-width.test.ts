import { describe, expect, it } from "vitest";
import { COLUMN_WIDTH_MAX, COLUMN_WIDTH_MIN, columnWidth, contentColumnWidth, fitContentWidths } from "@/lib/column-width";

const measure = (text: string) => text.length * 7;

describe("column width", () => {
  it("prefers a stored width over a fitted width", () => {
    expect(columnWidth("space", 320, { space: 200 }, { space: 140 })).toBe(200);
    expect(columnWidth("space", 320, {}, { space: 140 })).toBe(140);
  });

  it("sizes Space and Assignee columns to the longest content", () => {
    const space = contentColumnWidth("space", "Space", ["A", "Marinero Art"], measure);
    const assignees = contentColumnWidth("assignees", "Исполнитель", ["Monia", "Stanislav Manchinskii"], measure);
    expect(space).toBeGreaterThan(contentColumnWidth("space", "Space", ["A"], measure));
    expect(assignees).toBeGreaterThan(contentColumnWidth("assignees", "Исполнитель", ["Monia"], measure));
    expect(space).toBeGreaterThanOrEqual(COLUMN_WIDTH_MIN);
    expect(assignees).toBeLessThanOrEqual(COLUMN_WIDTH_MAX);
  });

  it("fits only columns without a stored width", () => {
    const fitted = fitContentWidths(
      ["space", "name", "assignees"],
      { space: "Space", assignees: "Исполнитель" },
      (key) => (key === "space" ? ["Long Space Name"] : ["Stanislav Manchinskii"]),
      { space: 180 },
    );
    expect(fitted.space).toBeUndefined();
    expect(fitted.assignees).toBeGreaterThan(COLUMN_WIDTH_MIN);
    expect(fitted.name).toBeUndefined();
  });
});
