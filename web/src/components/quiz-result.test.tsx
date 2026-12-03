import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { QuizResultView } from "./quiz-result";

describe("QuizResultView", () => {
  it("shows the score, skill changes and the next lesson", () => {
    render(
      <QuizResultView
        courseSlug="ai-foundations"
        result={{
          score: 2,
          max_score: 3,
          course_completed: false,
          next_lesson_id: "l2",
          skill_changes: [{ skill: "AI-DATA-01", name: "Tell features from labels", before: 0.4, after: 0.61 }],
        }}
      />,
    );
    expect(screen.getByText("Tell features from labels")).toBeInTheDocument();
    expect(screen.getByText("61%")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Next chapter →" })).toHaveAttribute("href", "/lessons/l2");
    expect(screen.getByRole("link", { name: "Back to course" })).toHaveAttribute("href", "/courses/ai-foundations");
  });

  it("celebrates a completed course", () => {
    render(
      <QuizResultView
        courseSlug="c"
        result={{ score: 3, max_score: 3, course_completed: true, next_lesson_id: null, skill_changes: [] }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Course completed");
    expect(screen.queryByRole("link", { name: "Next chapter →" })).not.toBeInTheDocument();
  });
});
