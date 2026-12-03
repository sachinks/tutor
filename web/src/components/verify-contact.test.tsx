import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Providers } from "@/components/providers";
import { api } from "@/core/api";

import { VerifyContact } from "./verify-contact";

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });

afterEach(() => vi.restoreAllMocks());

describe("VerifyContact", () => {
  it("verifies the student's own mobile with the code", async () => {
    const post = vi.spyOn(api, "POST").mockResolvedValue(ok({ id: 1, mobile_verified: true }) as never);
    render(
      <Providers>
        <VerifyContact destination="+919000000123" />
      </Providers>,
    );
    expect(screen.getByRole("heading", { name: "Confirm your mobile" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Code"), "654321");
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect(post).toHaveBeenCalledWith("/api/v1/auth/otp/verify", {
      body: { destination: "+919000000123", purpose: "verify_contact", code: "654321" },
    });
  });

  it("shows the server's message when the code is wrong", async () => {
    vi.spyOn(api, "POST").mockResolvedValue({
      error: { error: { code: "otp_invalid", message: "That code is wrong or has expired." } },
      response: new Response(null, { status: 400 }),
    } as never);
    render(
      <Providers>
        <VerifyContact destination="a@b.in" />
      </Providers>,
    );
    expect(screen.getByRole("heading", { name: "Confirm your email" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Code"), "000000");
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That code is wrong or has expired.");
  });
});
