import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Providers } from "@/components/providers";
import { api } from "@/core/api";

import ExplorePage from "./page";

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });
const unauthorised = { error: { error: { code: "not_authenticated", message: "Log in." } }, response: new Response(null, { status: 401 }) };
afterEach(() => vi.restoreAllMocks());

const QUESTIONS = Array.from({ length: 12 }, (_, i) => ({
  id: `q${i + 1}`,
  text: `Question ${i + 1}?`,
  options: [1, 2, 3, 4].map((o) => ({ id: `q${i + 1}o${o}`, text: `Option ${i + 1}.${o}` })),
}));
const RESULT = {
  version: "explore-v1-draft",
  top_area: "ai",
  areas: [
    { key: "ai", label: "AI & Technology", percent: 75, blurb: "You like building." },
    { key: "science", label: "Science", percent: 25, blurb: "" },
    { key: "commerce", label: "Commerce", percent: 0, blurb: "" },
    { key: "humanities", label: "Humanities", percent: 0, blurb: "" },
  ],
  suggestions: [{ slug: "ai-foundations", title: "AI Foundations", class_number: null, price_paise: 49900 }],
};

describe("Interest check (S3, D60)", () => {
  it("asks 12 questions one at a time, with Back, and shows where interests point", async () => {
    vi.spyOn(api, "GET").mockImplementation((async (path: string) =>
      path === "/api/v1/me" ? unauthorised : ok({ version: "explore-v1-draft", questions: QUESTIONS })) as never);
    const post = vi.spyOn(api, "POST").mockResolvedValue(ok(RESULT) as never);
    render(<Providers><ExplorePage /></Providers>);

    await userEvent.click(await screen.findByRole("button", { name: "Start" }));
    await userEvent.click(screen.getByRole("button", { name: "Option 1.2" }));
    expect(screen.getByText("Question 2 of 12")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "← Back" }));
    expect(screen.getByText("Question 1 of 12")).toBeInTheDocument();
    for (let i = 1; i <= 12; i++) await userEvent.click(screen.getByRole("button", { name: `Option ${i}.4` }));

    const sent = post.mock.calls[0]?.[1] as unknown as { body: { answers: Record<string, string> } };
    expect(Object.keys(sent.body.answers)).toHaveLength(12);
    expect(sent.body.answers.q1).toBe("q1o4");
    expect(await screen.findByRole("heading", { name: "Your interests point to AI & Technology" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /AI Foundations/ })).toHaveAttribute("href", "/courses/ai-foundations");
    expect(screen.getByText(/Nothing was saved/)).toBeInTheDocument(); // a visitor can't save
  });
});
