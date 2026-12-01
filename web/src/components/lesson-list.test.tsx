import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { LessonCard } from "@/core/learning";

import { LessonList, lessonHref, lessonLabel } from "./lesson-list";

const lesson = (over: Partial<LessonCard>): LessonCard => ({
  id: "l1",
  title: "Lesson",
  position: 1,
  est_minutes: 15,
  is_free: false,
  has_content: true,
  access: "open",
  finished: false,
  ...over,
});

describe("lessonLabel", () => {
  it("follows the API's access for a student", () => {
    expect(lessonLabel(lesson({ access: "free", is_free: true }))).toBe("free");
    expect(lessonLabel(lesson({ access: "open" }))).toBeNull();
    expect(lessonLabel(lesson({ access: "locked" }))).toBe("locked");
  });

  it("drops free for an enrolled student but keeps locked and soon", () => {
    expect(lessonLabel(lesson({ access: "free", is_free: true }), true)).toBeNull();
    expect(lessonLabel(lesson({ access: "locked" }), true)).toBe("locked");
    expect(lessonLabel(lesson({ has_content: false }), true)).toBe("soon");
    expect(lessonLabel(lesson({ access: "free", is_free: true }), false)).toBe("free");
  });

  it("only knows free lessons for visitors", () => {
    expect(lessonLabel(lesson({ access: null, is_free: true }))).toBe("free");
    expect(lessonLabel(lesson({ access: null, is_free: false }))).toBeNull();
  });

  it("says soon for a lesson without published content, whatever the access", () => {
    expect(lessonLabel(lesson({ has_content: false, access: "open" }))).toBe("soon");
  });
});

describe("lessonHref", () => {
  it("links open and free lessons, never locked or empty ones", () => {
    expect(lessonHref(lesson({ id: "x", access: "open" }))).toBe("/lessons/x");
    expect(lessonHref(lesson({ id: "x", access: "free", is_free: true }))).toBe("/lessons/x");
    expect(lessonHref(lesson({ access: "locked" }))).toBeNull();
    expect(lessonHref(lesson({ has_content: false }))).toBeNull();
  });

  it("lets visitors open free lessons only", () => {
    expect(lessonHref(lesson({ id: "x", access: null, is_free: true }))).toBe("/lessons/x");
    expect(lessonHref(lesson({ access: null, is_free: false }))).toBeNull();
  });
});

describe("LessonList", () => {
  it("lists lessons in order with minutes and tells screen readers which are finished", () => {
    render(
      <LessonList
        lessons={[
          lesson({ id: "a", title: "Integers", finished: true }),
          lesson({ id: "b", title: "Fractions", access: "locked" }),
        ]}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Integers (finished)");
    expect(items[1]).toHaveTextContent("Fractions");
    expect(items[1]).toHaveTextContent("locked");
    expect(screen.getByRole("link", { name: "Integers (finished)" })).toHaveAttribute("href", "/lessons/a");
    expect(screen.queryByRole("link", { name: "Fractions" })).not.toBeInTheDocument();
    expect(screen.getAllByText("15 min")).toHaveLength(2);
  });
});
