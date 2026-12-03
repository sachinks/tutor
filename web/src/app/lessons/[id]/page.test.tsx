import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Providers } from "@/components/providers";
import { api } from "@/core/api";

import LessonPage from "./page";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "l9" }),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }),
}));

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });

const RESPONSES: Record<string, unknown> = {
  "/api/v1/me": { id: "u1", full_name: "Esha Enrolled", student: { status: "active" } },
  "/api/v1/lessons/{lesson_id}": {
    id: "l9",
    title: "Reading a timetable",
    course_slug: "maths-8",
    course_title: "Maths 8",
    module_title: "Everyday maths",
    version_no: 1,
    sections: [{ heading: "Timetables", blocks: [{ type: "text", text: "Rows are trains." }] }],
    skills: [],
    has_quiz: false,
    quiz_in_progress: false,
  },
  "/api/v1/courses/{slug}": { enrolled: true, includes_ai_tutor: false, modules: [] },
  "/api/v1/lessons/{lesson_id}/finish": { finished: true, course_completed: false, next_lesson_id: "l10" },
};

afterEach(() => vi.restoreAllMocks());

describe("LessonPage", () => {
  it("finishes a lesson without a quiz and offers the next one", async () => {
    const calls: string[] = [];
    const respond = async (path: string) => {
      calls.push(path);
      return ok(RESPONSES[path]);
    };
    vi.spyOn(api, "GET").mockImplementation(respond as never);
    vi.spyOn(api, "POST").mockImplementation(respond as never);

    render(
      <Providers>
        <LessonPage />
      </Providers>,
    );
    expect(await screen.findByRole("heading", { name: "Reading a timetable" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /quiz/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Mark as finished" }));
    expect(await screen.findByText(/Chapter finished/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Next chapter →" })).toHaveAttribute("href", "/lessons/l10");
    expect(calls).toContain("/api/v1/lessons/{lesson_id}/finish");
  });
});
