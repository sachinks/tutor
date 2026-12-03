import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Providers } from "@/components/providers";
import { api } from "@/core/api";

import QuizPage from "./page";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "l1" }),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }),
}));

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });

const RESPONSES: Record<string, unknown> = {
  "/api/v1/me": { id: "u1", full_name: "Esha Enrolled", student: { status: "active" } },
  "/api/v1/lessons/{lesson_id}": { id: "l1", title: "What is data?", course_slug: "ai-foundations" },
  "/api/v1/lessons/{lesson_id}/quiz/start": {
    attempt_id: "a1",
    lesson_id: "l1",
    items: [{ position: 1, stem: "Which is the label?", options: ["Colour", "Name"], hints_available: 0, hints_used: 0, answered: false }],
  },
  "/api/v1/attempts/{attempt_id}/answers": {
    correct: true,
    correct_index: 1,
    explanation: "The name is what we predict.",
    misconception: null,
    mastery: { skill: "AI-DATA-01", level: "developing", score: 0.6 },
  },
  "/api/v1/attempts/{attempt_id}/submit": { score: 1, max_score: 1, skill_changes: [], course_completed: false, next_lesson_id: null },
};

afterEach(() => vi.restoreAllMocks());

describe("QuizPage", () => {
  it("starts exactly one attempt, even after submitting (no silent second attempt)", async () => {
    const calls: string[] = [];
    const respond = async (path: string) => {
      calls.push(path);
      return ok(RESPONSES[path]);
    };
    vi.spyOn(api, "GET").mockImplementation(respond as never);
    vi.spyOn(api, "POST").mockImplementation(respond as never);

    render(
      <Providers>
        <QuizPage />
      </Providers>,
    );
    await userEvent.click(await screen.findByLabelText("Name"));
    await userEvent.click(screen.getByRole("button", { name: "Check answer" }));
    await userEvent.click(await screen.findByRole("button", { name: "See results" }));
    expect(await screen.findByText("Back to course")).toBeInTheDocument();

    await new Promise((r) => setTimeout(r, 50)); // let any refetch triggered by the submit run
    await waitFor(() =>
      expect(calls.filter((p) => p === "/api/v1/lessons/{lesson_id}/quiz/start")).toHaveLength(1),
    );
    expect(calls).toContain("/api/v1/attempts/{attempt_id}/submit");
  });
});
