import { describe, expect, it } from "vitest";
import {
  COLUMN_WIDTH_MAX,
  COLUMN_WIDTH_MIN,
  NAME_WIDTH_MAX,
  NAME_WIDTH_MIN,
  clampColumnWidth,
  columnWidth,
  contentColumnWidth,
  defaultColumnWidth,
  fitContentWidths,
  isFitContentColumn,
} from "@/lib/column-width";

const measure = (text: string) => text.length * 7;

describe("column width", () => {
  it("clamps resized columns and keeps the name column wider", () => {
    expect(clampColumnWidth("status", 20)).toBe(COLUMN_WIDTH_MIN);
    expect(clampColumnWidth("status", 900)).toBe(COLUMN_WIDTH_MAX);
    expect(clampColumnWidth("name", 20)).toBe(NAME_WIDTH_MIN);
    expect(clampColumnWidth("name", 900)).toBe(NAME_WIDTH_MAX);
    expect(columnWidth("start", 320)).toBe(defaultColumnWidth("start"));
    expect(columnWidth("name", 280)).toBe(280);
  });

  it("prefers a stored width over a fitted width", () => {
    expect(columnWidth("space", 320, { space: 200 }, { space: 140 })).toBe(200);
    expect(columnWidth("space", 320, {}, { space: 140 })).toBe(140);
  });

  it("sizes Space, Project and Assignee columns to the longest content", () => {
    const space = contentColumnWidth("space", "Space", ["A", "Marinero Art"], measure);
    const project = contentColumnWidth("project", "Проект", ["A", "Marinero Art"], measure);
    const assignees = contentColumnWidth("assignees", "Исполнитель", ["Monia", "Stanislav Manchinskii"], measure);
    expect(space).toBeGreaterThan(contentColumnWidth("space", "Space", ["A"], measure));
    expect(project).toBeGreaterThan(contentColumnWidth("project", "Проект", ["A"], measure));
    expect(assignees).toBeGreaterThan(contentColumnWidth("assignees", "Исполнитель", ["Monia"], measure));
    expect(space).toBeGreaterThanOrEqual(COLUMN_WIDTH_MIN);
    expect(project).toBeGreaterThanOrEqual(COLUMN_WIDTH_MIN);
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

  it("fits Space, Project and Assignee columns and clamps very long content", () => {
    expect(isFitContentColumn("space")).toBe(true);
    expect(isFitContentColumn("project")).toBe(true);
    expect(isFitContentColumn("assignees")).toBe(true);
    expect(isFitContentColumn("status")).toBe(false);
    const fitted = fitContentWidths(
      ["space", "project", "status", "assignees"],
      { space: "Space", project: "Проект", status: "Статус", assignees: "Исполнитель" },
      (key) => (key === "space" ? ["A"] : key === "project" ? ["Website"] : key === "assignees" ? ["Monia"] : ["to do"]),
    );
    expect(fitted.space).toBeGreaterThanOrEqual(COLUMN_WIDTH_MIN);
    expect(fitted.project).toBeGreaterThanOrEqual(COLUMN_WIDTH_MIN);
    expect(fitted.assignees).toBeGreaterThanOrEqual(COLUMN_WIDTH_MIN);
    expect(fitted.status).toBeUndefined();
    expect(contentColumnWidth("space", "Space", ["x".repeat(200)], measure)).toBe(COLUMN_WIDTH_MAX);
    expect(contentColumnWidth("project", "Проект", ["x".repeat(200)], measure)).toBe(COLUMN_WIDTH_MAX);
  });
});
