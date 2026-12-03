import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { QuizItem } from "@/core/lesson";

import { QuizQuestion } from "./quiz-question";

const item: QuizItem = {
  position: 1,
  stem: "Which column is the **label**?",
  options: ["Colour", "Weight", "Name"],
  hints_available: 2,
  hints_used: 0,
  answered: false,
};

const props = {
  item,
  total: 3,
  hints: [],
  hintsLeft: 2,
  feedback: null,
  busy: false,
  isLast: false,
  onHint: vi.fn(),
  onAnswer: vi.fn(),
  onNext: vi.fn(),
};

describe("QuizQuestion", () => {
  it("checks only after an option is picked", async () => {
    const onAnswer = vi.fn();
    render(<QuizQuestion {...props} onAnswer={onAnswer} />);
    const check = screen.getByRole("button", { name: "Check answer" });
    expect(check).toBeDisabled();
    await userEvent.click(screen.getByLabelText("Name"));
    await userEvent.click(check);
    expect(onAnswer).toHaveBeenCalledWith(2);
  });

  it("offers hints while there are some left and warns about the credit", async () => {
    const onHint = vi.fn();
    render(<QuizQuestion {...props} hints={["The label is what we predict."]} hintsLeft={1} onHint={onHint} />);
    expect(screen.getByText("The label is what we predict.")).toBeInTheDocument();
    expect(screen.getByText(/lowers the credit/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show a hint (1 left)" }));
    expect(onHint).toHaveBeenCalled();
  });

  it("shows the feedback, locks the options and moves on", async () => {
    const onNext = vi.fn();
    render(
      <QuizQuestion
        {...props}
        isLast
        onNext={onNext}
        feedback={{
          correct: false,
          correct_index: 2,
          explanation: "The label is the answer to predict.",
          misconception: "Colour is observed, so it's a feature.",
          mastery: { skill: "AI-DATA-01", level: "weak", score: 0.2 },
        }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("✗ Not quite");
    expect(screen.getByText("Colour is observed, so it's a feature.")).toBeInTheDocument();
    expect(screen.getByLabelText("Colour")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Check answer" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "See results" }));
    expect(onNext).toHaveBeenCalled();
  });
});
