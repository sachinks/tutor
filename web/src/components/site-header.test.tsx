import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Providers } from "@/components/providers";
import { api } from "@/core/api";

import { SiteHeader } from "./site-header";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });

afterEach(() => vi.restoreAllMocks());

describe("SiteHeader", () => {
  it("shows the logged-out header as soon as the account logs out (regression: it kept the old name)", async () => {
    vi.spyOn(api, "GET").mockResolvedValueOnce(ok({ id: "u1", full_name: "Meena Sen" }) as never);
    vi.spyOn(api, "POST").mockResolvedValue(ok({ ok: true }) as never);
    render(
      <Providers>
        <SiteHeader />
      </Providers>,
    );
    await userEvent.click(await screen.findByRole("button", { name: "Log out" }));
    expect(await screen.findByRole("link", { name: "Log in" })).toBeInTheDocument();
    expect(screen.queryByText("Meena Sen")).not.toBeInTheDocument();
  });
});
