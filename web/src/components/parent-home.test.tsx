import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Providers } from "@/components/providers";
import { api } from "@/core/api";

import { ParentHome } from "./parent-home";

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });

afterEach(() => vi.restoreAllMocks());

const PROGRESS = {
  child: { id: "k1", full_name: "Riya Sen", class_number: 8, status: "active" },
  courses: [{ id: "c1" }],
  mastery: { not_started: 0, weak: 1, developing: 0, mastered: 2 },
  recent_quizzes: [],
  lessons_finished: 3,
  streak_days: 2,
};

describe("ParentHome", () => {
  it("shows each child with status and a short summary, linking to their page", async () => {
    vi.spyOn(api, "GET").mockResolvedValue(ok(PROGRESS) as never);
    render(
      <Providers>
        <ParentHome items={[{ id: "k1", full_name: "Riya Sen", class_number: 8, status: "active" }]} />
      </Providers>,
    );
    const card = screen.getByRole("link", { name: /Riya Sen/ });
    expect(card).toHaveAttribute("href", "/children/k1");
    expect(screen.getByText("Learning")).toBeInTheDocument();
    expect(await screen.findByText("3 chapters finished · 1 course · 2 days in a row")).toBeInTheDocument();
  });

  it("says how children get linked when there are none", () => {
    render(
      <Providers>
        <ParentHome items={[]} />
      </Providers>,
    );
    expect(screen.getByText(/No children linked yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add a child" })).toHaveAttribute("href", "/children/new");
  });
});
