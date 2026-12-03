import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { CourseDetail } from "@/core/learning";

import { ChapterNav, neighbours } from "./chapter-nav";

const lesson = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id,
  title,
  est_minutes: 10,
  has_content: true,
  is_free: false,
  access: "open",
  finished: false,
  ...extra,
});

const course = {
  title: "AI Foundations",
  enrolled: true,
  modules: [
    {
      position: 1,
      title: "Data",
      lessons: [
        lesson("a", "What is data?", { finished: true }),
        lesson("b", "Learning from examples"),
        lesson("c", "Is the model any good?", { access: "locked" }),
        lesson("d", "Coming soon", { has_content: false }),
      ],
    },
  ],
} as unknown as CourseDetail;

describe("ChapterNav", () => {
  it("lists the chapters with done, current and locked ones, and the course progress", () => {
    render(<ChapterNav course={course} currentId="b" />);
    const done = screen.getByRole("link", { name: /What is data\?/ });
    expect(done).toHaveAttribute("href", "/lessons/a");
    expect(done).toHaveTextContent("(done)"); // said to screen readers; sighted users see the tick
    expect(screen.getByRole("link", { name: /Learning from examples/ })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: /Is the model any good/ })).not.toBeInTheDocument();
    expect(screen.getByText("locked")).toBeInTheDocument();
    expect(screen.queryByText(/Coming soon/)).not.toBeInTheDocument(); // no content yet: not a chapter to read
    expect(screen.getByText("1 of 3 chapters done")).toBeInTheDocument();
  });

  it("finds the previous and next chapter the student can open", () => {
    expect(neighbours(course, "b")).toMatchObject({ previous: { id: "a" }, next: null }); // c is locked
    expect(neighbours(course, "a")).toMatchObject({ previous: null, next: { id: "b" } });
    expect(neighbours(course, "zzz")).toEqual({ previous: null, next: null });
  });
});
