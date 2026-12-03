import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Providers } from "@/components/providers";
import { api } from "@/core/api";

import PathPage from "./page";

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });
const unauthorised = { error: { error: { code: "not_authenticated", message: "Log in." } }, response: new Response(null, { status: 401 }) };
afterEach(() => vi.restoreAllMocks());

const STAGES = [
  { stage: 1, label: "Build your foundation" },
  { stage: 2, label: "Explore" },
  { stage: 5, label: "Go further (Frontier AI)" },
];
const item = (over: object) => ({ type: "course", id: "x", slug: "x", title: "X", summary: "", subject: null, class_number: 8, path_stage: 1, track: null, price_paise: 99900, ...over });

describe("Learning path (D59)", () => {
  it("puts each course and programme on its stage and says when a stage is still being written", async () => {
    vi.spyOn(api, "GET").mockImplementation((async (path: string) => {
      if (path === "/api/v1/me") return unauthorised;
      if (path === "/api/v1/catalogue/facets") return ok({ disciplines: [], boards: [], classes: [], stages: STAGES });
      return ok({
        results: [
          item({ id: "1", slug: "maths-8", title: "Mathematics · Class 8" }),
          item({ id: "2", slug: "explore-ai", title: "Explore AI", type: "programme", path_stage: 2, price_paise: 79900 }),
        ],
        page: 1,
        page_size: 50,
        total: 2,
      });
    }) as never);
    render(<Providers><PathPage /></Providers>);
    expect(await screen.findByRole("link", { name: /Mathematics · Class 8/ })).toHaveAttribute("href", "/courses/maths-8");
    expect(screen.getByRole("link", { name: /Explore AI/ })).toHaveAttribute("href", "/programmes/explore-ai");
    expect(screen.getByRole("heading", { name: "Go further (Frontier AI)" })).toBeInTheDocument();
    expect(screen.getByText("Courses for this stage are being written.")).toBeInTheDocument();
  });
});
