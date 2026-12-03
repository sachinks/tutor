import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Providers } from "@/components/providers";
import { api } from "@/core/api";

import CoursesPage from "./page";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace }),
  usePathname: () => "/courses",
  useSearchParams: () => new URLSearchParams(search),
}));

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });
const unauthorised = { error: { error: { code: "not_authenticated", message: "Log in." } }, response: new Response(null, { status: 401 }) };

const FACETS = {
  disciplines: [{ slug: "core", name: "Core", subjects: [{ slug: "science", name: "Science" }] }],
  boards: [{ code: "CBSE", name: "CBSE" }, { code: "ICSE", name: "ICSE" }],
  classes: [{ number: 8, label: "Class 8" }, { number: 9, label: "Class 9" }],
  stages: [],
};
const PAGE = {
  results: [
    { type: "course", id: "c1", slug: "science-class-8", title: "Science · Class 8", summary: "", subject: "science", class_number: 8, path_stage: 1, track: null, price_paise: 99900 },
  ],
  page: 1,
  page_size: 12,
  total: 1,
};

function mockApi(me: unknown) {
  return vi.spyOn(api, "GET").mockImplementation((async (path: string) => {
    if (path === "/api/v1/me") return me;
    if (path === "/api/v1/catalogue/facets") return ok(FACETS);
    return ok(PAGE);
  }) as never);
}

beforeEach(() => {
  search = "";
  replace.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe("Courses page", () => {
  it("starts a student on their own class and board", async () => {
    const get = mockApi(ok({ id: "u1", full_name: "Meena Sen", student: { class_number: 8, board: "CBSE", status: "active" } }));
    render(<Providers><CoursesPage /></Providers>);
    expect(await screen.findByRole("link", { name: /Science · Class 8/ })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/api/v1/catalogue/items", {
      params: { query: { type: "course", class_number: 8, board: "CBSE", page: 1, page_size: 12 } },
    });
    expect(screen.getByLabelText("Class")).toHaveValue("8");
    expect(screen.getByRole("status")).toHaveTextContent("1 course");
  });

  it("shows a visitor every course and writes a chosen filter to the URL", async () => {
    const get = mockApi(unauthorised);
    render(<Providers><CoursesPage /></Providers>);
    await screen.findByRole("link", { name: /Science · Class 8/ });
    expect(get).toHaveBeenCalledWith("/api/v1/catalogue/items", {
      params: { query: { type: "course", page: 1, page_size: 12 } },
    });
    await userEvent.selectOptions(screen.getByLabelText("Board"), "ICSE");
    expect(replace).toHaveBeenCalledWith("/courses?class=all&board=ICSE&subject=all", { scroll: false });
  });

  it("offers all courses when the filters match nothing", async () => {
    search = "class=9&board=ICSE&subject=science";
    vi.spyOn(api, "GET").mockImplementation((async (path: string) => {
      if (path === "/api/v1/me") return unauthorised;
      if (path === "/api/v1/catalogue/facets") return ok(FACETS);
      return ok({ ...PAGE, results: [], total: 0 });
    }) as never);
    render(<Providers><CoursesPage /></Providers>);
    expect(await screen.findByText("No courses match these filters yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show all courses" })).toHaveAttribute("href", "/courses?class=all&board=all&subject=all");
  });
});
