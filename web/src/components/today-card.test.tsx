import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TodayCard } from "./today-card";

describe("TodayCard", () => {
  it("shows the lesson, the review and the streak", () => {
    render(
      <TodayCard
        today={{
          streak_days: 3,
          next_lesson: { id: "l1", title: "Integers", course_title: "Maths 8" },
          review: { skill_code: "M8.1", skill_name: "Adding integers", level: "weak", lesson_id: "l0" },
          next_session: null,
        }}
      />,
    );
    expect(screen.getByText(/3-day streak/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Integers" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start reading" })).toHaveAttribute("href", "/lessons/l1");
    expect(screen.getByRole("link", { name: "Adding integers" })).toHaveAttribute("href", "/lessons/l0");
  });

  it("handles an empty plan", () => {
    render(<TodayCard today={{ streak_days: 0, next_lesson: null, review: null, next_session: null }} />);
    expect(screen.getByText(/No streak yet/)).toBeInTheDocument();
    expect(screen.getByText("No new chapter planned for today.")).toBeInTheDocument();
  });
});
