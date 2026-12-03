import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { CourseProgress } from "@/core/learning";

import { CourseCard } from "./course-card";

const base: CourseProgress = {
  id: "c1",
  slug: "maths-8",
  title: "Maths 8",
  subject: "maths",
  class_number: 8,
  enrolled: true,
  lessons_total: 10,
  lessons_finished: 4,
  percent: 40,
  completed: false,
  next_lesson: { id: "l5", title: "Linear equations" },
};

describe("CourseCard", () => {
  it("links to the course page and shows progress and the next lesson", () => {
    render(<CourseCard course={base} />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/courses/maths-8");
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    expect(screen.getByText("4/10 lessons")).toBeInTheDocument();
    expect(screen.getByText("Linear equations")).toBeInTheDocument();
    expect(screen.queryByText("free lessons")).not.toBeInTheDocument();
  });

  it("shows no internal slugs (course titles already name subject and class)", () => {
    render(<CourseCard course={{ ...base, subject: "ai-foundations", class_number: null }} />);
    expect(screen.queryByText(/ai-foundations/)).not.toBeInTheDocument();
  });

  it("marks a course started through free lessons", () => {
    render(<CourseCard course={{ ...base, enrolled: false }} />);
    expect(screen.getByText("free lessons")).toBeInTheDocument();
  });

  it("says the free chapters are done instead of pointing at a locked one", () => {
    render(<CourseCard course={{ ...base, enrolled: false, next_lesson: null }} />);
    expect(screen.getByText("Free chapters done. The rest comes with the full course.")).toBeInTheDocument();
  });

  it("shows completed instead of a next lesson", () => {
    render(<CourseCard course={{ ...base, completed: true, percent: 100, lessons_finished: 10 }} />);
    expect(screen.getByText("completed")).toBeInTheDocument();
    expect(screen.queryByText("Linear equations")).not.toBeInTheDocument();
  });
});
