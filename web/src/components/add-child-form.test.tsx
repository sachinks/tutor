import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AddChildForm } from "./add-child-form";

const props = {
  boards: [{ code: "CBSE", name: "CBSE" }],
  classes: [{ number: 8, label: "Class 8" }],
  consentText: "We keep your child's name…",
  consentVersion: "2026-10-v1",
  ownContacts: ["+919000000001"],
};

async function fill(contact = "9000000555") {
  await userEvent.type(screen.getByLabelText("Child's name"), "Arjun Sen");
  await userEvent.type(screen.getByLabelText("Child's email or mobile"), contact);
  await userEvent.type(screen.getByLabelText("Password for your child"), "Child-2026-ok");
  await userEvent.selectOptions(screen.getByLabelText("Class"), "8");
  await userEvent.selectOptions(screen.getByLabelText("Board"), "CBSE");
  await userEvent.type(screen.getByLabelText("City"), "Kolkata");
  await userEvent.selectOptions(screen.getByLabelText("You are their"), "father");
}

describe("AddChildForm", () => {
  it("shows the terms and sends the child's details once the parent agrees", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<AddChildForm {...props} onSubmit={onSubmit} />);
    expect(screen.getByLabelText("Consent text")).toHaveTextContent("We keep your child's name…");
    expect(screen.getByText("Version 2026-10-v1")).toBeInTheDocument();
    await fill();

    await userEvent.click(screen.getByRole("button", { name: "Add child" }));
    expect(await screen.findByText("Tick the box to agree to the terms.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.click(screen.getByLabelText(/I am this child's parent or guardian/));
    await userEvent.click(screen.getByRole("button", { name: "Add child" }));
    expect(onSubmit).toHaveBeenCalledWith({
      full_name: "Arjun Sen",
      contact: "9000000555",
      password: "Child-2026-ok",
      class_number: 8,
      board_code: "CBSE",
      city: "Kolkata",
      school_name: "",
      relationship: "father",
    });
  });

  it("refuses the parent's own mobile for the child", async () => {
    const onSubmit = vi.fn();
    render(<AddChildForm {...props} onSubmit={onSubmit} />);
    await fill("9000000001");
    await userEvent.click(screen.getByLabelText(/I am this child's parent or guardian/));
    await userEvent.click(screen.getByRole("button", { name: "Add child" }));
    expect(await screen.findByText("Use your child's own email or mobile, not yours.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
