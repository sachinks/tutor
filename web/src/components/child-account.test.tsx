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

  it("turns a paused account back on only after the parent reads the terms and ticks", async () => {
    const post = vi.spyOn(api, "POST").mockResolvedValue(ok({ ok: true, message: "Consent restored." }) as never);
    vi.spyOn(api, "GET").mockResolvedValue(ok({ consent_version: "2026-10-v1", consent_text: "We keep…" }) as never);
    render(
      <Providers>
        <ChildAccount childId="k1" name="Riya" status="paused" />
      </Providers>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Turn the account back on" }));
    expect(await screen.findByLabelText("Consent text")).toHaveTextContent("We keep…");
    const agree = screen.getByRole("button", { name: "Agree and turn it on" });
    expect(agree).toBeDisabled();
    await userEvent.click(screen.getByLabelText(/I am Riya's parent or guardian/));
    await userEvent.click(agree);
    expect(post).toHaveBeenCalledWith("/api/v1/parent/children/{child_id}/consent/restore", {
      params: { path: { child_id: "k1" } },
      body: { accept: true, consent_version: "2026-10-v1" },
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Riya can learn again.");
  });

  it("shows the new terms and asks for the tick again when they changed meanwhile", async () => {
    vi.spyOn(api, "GET")
      .mockResolvedValueOnce(ok({ consent_version: "v1", consent_text: "Old terms" }) as never)
      .mockResolvedValue(ok({ consent_version: "v2", consent_text: "New terms" }) as never);
    vi.spyOn(api, "POST").mockResolvedValue({
      error: { error: { code: "consent_changed", message: "The terms were updated while you were reading." } },
      response: new Response(null, { status: 409 }),
    } as never);
    render(
      <Providers>
        <ChildAccount childId="k1" name="Riya" status="paused" />
      </Providers>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Turn the account back on" }));
    expect(await screen.findByLabelText("Consent text")).toHaveTextContent("Old terms");
    await userEvent.click(screen.getByLabelText(/I am Riya's parent or guardian/));
    await userEvent.click(screen.getByRole("button", { name: "Agree and turn it on" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The terms were updated while you were reading.");
    expect(await screen.findByText("New terms")).toBeInTheDocument();
    expect(screen.getByLabelText(/I am Riya's parent or guardian/)).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Agree and turn it on" })).toBeDisabled();
  });
});
