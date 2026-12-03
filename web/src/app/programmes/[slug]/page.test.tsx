import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Providers } from "@/components/providers";
import { api } from "@/core/api";

import ProgrammePage from "./page";

vi.mock("next/navigation", () => ({ useParams: () => ({ slug: "class-8-foundation" }) }));
const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });
const unauthorised = { error: { error: { code: "not_authenticated", message: "Log in." } }, response: new Response(null, { status: 401 }) };
afterEach(() => vi.restoreAllMocks());

describe("Programme page (D59)", () => {
  it("lists the included courses and the saving against buying them separately", async () => {
    vi.spyOn(api, "GET").mockImplementation((async (path: string) => {
      if (path === "/api/v1/me") return unauthorised;
      return ok({
        id: "p1",
        slug: "class-8-foundation",
        title: "Class 8 Foundation",
        summary: "Maths and Science for Class 8.",
        path_stage: 1,
        path_stage_label: "Build your foundation",
        class_number: 8,
        price_paise: 179900,
        courses: [
          { slug: "mathematics-class-8", title: "Mathematics · Class 8", required: true, price_paise: 99900 },
          { slug: "science-class-8", title: "Science · Class 8", required: true, price_paise: 99900 },
        ],
      });
    }) as never);
    render(<Providers><ProgrammePage /></Providers>);
    expect(await screen.findByRole("heading", { name: "Class 8 Foundation" })).toBeInTheDocument();
    expect(screen.getByText("2 courses included")).toBeInTheDocument();
    expect(screen.getByText(/Save ₹199 against ₹1,998/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Science · Class 8/ })).toHaveAttribute("href", "/courses/science-class-8");
    expect(screen.queryByRole("button", { name: "Ask a parent to unlock" })).not.toBeInTheDocument(); // visitors don't ask
  });
});
