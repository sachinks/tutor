import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Providers } from "@/components/providers";
import { api } from "@/core/api";

import { SignupLink } from "./signup-link";
import { TesterBanner } from "./tester-banner";

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });

afterEach(() => vi.restoreAllMocks());

function show(site: { signup_open: boolean; demo: boolean }) {
  vi.spyOn(api, "GET").mockResolvedValue(ok(site) as never);
  render(
    <Providers>
      <TesterBanner />
      <SignupLink />
    </Providers>,
  );
}

describe("site switches (D55)", () => {
  it("on the hosted demo: a tester banner and no sign-up link", async () => {
    show({ signup_open: false, demo: true });
    expect(await screen.findByRole("note")).toHaveTextContent("Test version with made-up data");
    expect(screen.queryByRole("link", { name: "Create a student account" })).not.toBeInTheDocument();
  });

  it("where sign-up is open and the data is real: a sign-up link and no banner", async () => {
    show({ signup_open: true, demo: false });
    expect(await screen.findByRole("link", { name: "Create a student account" })).toHaveAttribute("href", "/signup");
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });
});
