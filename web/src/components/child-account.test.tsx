import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Providers } from "@/components/providers";
import { api } from "@/core/api";

import { ChildAccount } from "./child-account";

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });

afterEach(() => vi.restoreAllMocks());

describe("ChildAccount", () => {
  it("pauses only after the parent confirms", async () => {
    const post = vi.spyOn(api, "POST").mockResolvedValue(ok({ ok: true, message: "Consent withdrawn." }) as never);
    vi.spyOn(api, "GET").mockResolvedValue(ok(null) as never);
    render(
      <Providers>
        <ChildAccount childId="k1" name="Riya" status="active" />
      </Providers>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Pause Riya's account" }));
    expect(post).not.toHaveBeenCalled();
    expect(screen.getByText(/won't be able to open lessons/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Pause the account" }));
    expect(post).toHaveBeenCalledWith("/api/v1/parent/children/{child_id}/consent/withdraw", {
      params: { path: { child_id: "k1" } },
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Riya's account is paused.");
  });

  it("can back out of pausing", async () => {
    const post = vi.spyOn(api, "POST");
    render(
      <Providers>
        <ChildAccount childId="k1" name="Riya" status="active" />
      </Providers>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Pause Riya's account" }));
    await userEvent.click(screen.getByRole("button", { name: "Keep it on" }));
    expect(screen.getByRole("button", { name: "Pause Riya's account" })).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("turns a paused account back on", async () => {
    const post = vi.spyOn(api, "POST").mockResolvedValue(ok({ ok: true, message: "Consent restored." }) as never);
    vi.spyOn(api, "GET").mockResolvedValue(ok(null) as never);
    render(
      <Providers>
        <ChildAccount childId="k1" name="Riya" status="paused" />
      </Providers>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Turn the account back on" }));
    expect(post).toHaveBeenCalledWith("/api/v1/parent/children/{child_id}/consent/restore", {
      params: { path: { child_id: "k1" } },
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Riya can learn again.");
  });
});
