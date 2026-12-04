import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as rtlRender, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as parent from "@/core/parent";

import { ChildTutor } from "./child-tutor";

const render = (ui: React.ReactElement) =>
  rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

beforeEach(() => vi.restoreAllMocks());

function mockTutor(data: parent.ChildTutor) {
  vi.spyOn(parent, "useChildTutor").mockReturnValue({ data, isError: false } as never);
}

describe("ChildTutor", () => {
  it("shows topics without any chat text when nothing is flagged", () => {
    mockTutor({
      days: 30,
      topics: [{ lesson_title: "What is data?", course_title: "AI Foundations", questions: 3, last_at: "2026-12-01T10:00:00Z" }],
      flagged: [],
    });
    render(<ChildTutor childId="c1" name="Esha" />);
    expect(screen.getByText("3 questions")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Chat" })).not.toBeInTheDocument();
  });

  it("shows a flagged chat in full with what to do", () => {
    mockTutor({
      days: 30,
      topics: [],
      flagged: [
        {
          conversation_id: "x",
          lesson_title: "Sorting data",
          course_title: "AI Foundations",
          flagged_at: "2026-12-03T10:00:00Z",
          categories: ["Bullying"],
          severity: "high",
          status: "open",
          messages: [
            { role: "student", text: "they bully me", created_at: "2026-12-03T10:00:00Z", flagged: true },
            { role: "tutor", text: "Please tell an adult you trust.", created_at: "2026-12-03T10:00:04Z", flagged: false },
          ],
        },
      ],
    });
    render(<ChildTutor childId="c1" name="Esha" />);
    expect(screen.getByText("Bullying")).toBeInTheDocument();
    expect(screen.getByText("they bully me")).toBeInTheDocument();
    expect(screen.getByText(/Childline India: 1098/)).toBeInTheDocument();
    expect(screen.getByText(/hasn't asked the tutor anything/)).toBeInTheDocument();
  });
});
