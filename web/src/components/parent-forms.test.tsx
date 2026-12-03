import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ApproveForm, VerifyCodeForm } from "./parent-forms";

describe("ApproveForm", () => {
  it("approves only after the parent ticks the consent box", async () => {
    const onApprove = vi.fn().mockResolvedValue(undefined);
    render(<ApproveForm childName="Riya" consentText="We keep…" consentVersion="v1" onApprove={onApprove} />);
    const approve = screen.getByRole("button", { name: "Approve and let Riya start" });
    expect(approve).toBeDisabled();
    await userEvent.selectOptions(screen.getByLabelText("You are Riya's"), "father");
    await userEvent.click(screen.getByLabelText(/I am Riya's parent or guardian/));
    await userEvent.click(approve);
    expect(onApprove).toHaveBeenCalledWith("father");
  });
});

describe("VerifyCodeForm", () => {
  it("sends the typed code and can ask for a new one", async () => {
    const onVerify = vi.fn().mockResolvedValue(undefined);
    const onResend = vi.fn();
    render(<VerifyCodeForm destination="+919000000001" onVerify={onVerify} onResend={onResend} resending={false} />);
    expect(screen.getByText("+919000000001")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Code"), " 123456 ");
    await userEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect(onVerify).toHaveBeenCalledWith("123456");
    await userEvent.click(screen.getByRole("button", { name: "Send a new code" }));
    expect(onResend).toHaveBeenCalled();
  });
});
