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
          review: { skill_code: "M8.1", skill_name: "Adding integers", level: "weak", lesson_id: null },
          next_session: null,
        }}
      />,
    );
    expect(screen.getByText("3 days")).toBeInTheDocument();
    expect(screen.getByText("Integers")).toBeInTheDocument();
    expect(screen.getByText("Adding integers")).toBeInTheDocument();
  });

  it("handles an empty plan", () => {
    render(<TodayCard today={{ streak_days: 0, next_lesson: null, review: null, next_session: null }} />);
    expect(screen.getByText("no streak yet")).toBeInTheDocument();
    expect(screen.getByText("No new lesson planned for today.")).toBeInTheDocument();
  });
});
