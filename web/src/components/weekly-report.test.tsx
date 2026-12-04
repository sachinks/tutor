import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as rtlRender, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as parent from "@/core/parent";

import { WeeklyReport } from "./weekly-report";

const render = (ui: React.ReactElement) =>
  rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

const report: parent.WeeklyReport = {
  period_start: "2026-11-28",
  period_end: "2026-12-04",
  text: "Esha studied on **3 days**.",
  written_by_ai: true,
  prompt_version: "report/v1",
  created_at: "2026-12-04T10:00:00Z",
  facts: {
    active_days: 3,
    lessons_finished: ["What is data?", "Sorting data"],
    quizzes: 2,
    average_percent: 83,
    newly_mastered: ["Tell features from labels"],
    needs_practice: ["Read a bar chart"],
    tutor_questions: 5,
    tutor_topics: [],
    streak_days: 2,
  },
};

beforeEach(() => vi.restoreAllMocks());

describe("WeeklyReport", () => {
  it("shows the note next to the facts it was written from", () => {
    vi.spyOn(parent, "useChildReport").mockReturnValue({ data: report, isError: false } as never);
    render(<WeeklyReport childId="c1" name="Esha" />);
    expect(screen.getByText("3 days").tagName).toBe("STRONG");
    expect(screen.getByText("3 of 7")).toBeInTheDocument();
    expect(screen.getByText("2 · 83% average")).toBeInTheDocument();
    expect(screen.getByText(/Written by AI from Esha's learning record: counts and lesson names, never what Esha wrote/)).toBeInTheDocument();
  });

  it("says plainly when it is a summary, not AI", () => {
    vi.spyOn(parent, "useChildReport").mockReturnValue({ data: { ...report, written_by_ai: false }, isError: false } as never);
    render(<WeeklyReport childId="c1" name="Esha" />);
    expect(screen.getByText("A summary of Esha's learning record.")).toBeInTheDocument();
  });
});
