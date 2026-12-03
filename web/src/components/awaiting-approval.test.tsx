import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Providers } from "@/components/providers";
import { api } from "@/core/api";

import { AwaitingApproval } from "./awaiting-approval";

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });

afterEach(() => vi.restoreAllMocks());

describe("AwaitingApproval", () => {
  it("sends the link again and shows the server's answer", async () => {
    vi.spyOn(api, "POST").mockResolvedValue(ok({ ok: true, message: "Approval link sent again." }) as never);
    render(
      <Providers>
        <AwaitingApproval />
      </Providers>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Send the link again" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Approval link sent again.");
  });

  it("sends the link to a corrected parent contact", async () => {
    const patch = vi.spyOn(api, "PATCH").mockResolvedValue(ok({ ok: true, message: "A new approval link was sent." }) as never);
    render(
      <Providers>
        <AwaitingApproval />
      </Providers>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Change parent's contact" }));
    await userEvent.type(screen.getByLabelText("Parent's mobile or email"), "9000000777");
    await userEvent.click(screen.getByRole("button", { name: "Send to this contact" }));
    expect(await screen.findByRole("status")).toHaveTextContent("A new approval link was sent.");
    expect(patch).toHaveBeenCalledWith("/api/v1/consent/requests/parent-contact", { body: { parent_contact: "9000000777" } });
  });
});
