import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { StudentSignupForm } from "./student-signup-form";

const boards = [{ code: "CBSE", name: "CBSE" }];
const classes = [{ number: 8, label: "Class 8" }];

async function fill(parentContact: string) {
  await userEvent.type(screen.getByLabelText("Your name"), "Riya Sen");
  await userEvent.type(screen.getByLabelText("Your email or mobile"), "9000000123");
  await userEvent.type(screen.getByLabelText("Password"), "Signup-Pass-2026");
  await userEvent.selectOptions(screen.getByLabelText("Class"), "8");
  await userEvent.selectOptions(screen.getByLabelText("Board"), "CBSE");
  await userEvent.type(screen.getByLabelText("City"), "Kolkata");
  await userEvent.type(screen.getByLabelText("Parent's mobile or email"), parentContact);
}

describe("StudentSignupForm", () => {
  it("asks for everything it needs before submitting", async () => {
    const onSubmit = vi.fn();
    render(<StudentSignupForm boards={boards} classes={classes} onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Enter your name.")).toBeInTheDocument();
    expect(screen.getByText("Choose your class.")).toBeInTheDocument();
    expect(screen.getByText("Enter your parent's mobile number or email.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("refuses the student's own contact as the parent's", async () => {
    const onSubmit = vi.fn();
    render(<StudentSignupForm boards={boards} classes={classes} onSubmit={onSubmit} />);
    await fill("9000000123");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Enter your parent's contact, not your own.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits the class as a number and shows the server's answer", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<StudentSignupForm boards={boards} classes={classes} onSubmit={onSubmit} serverError="This mobile is already registered." />);
    await fill("9000000456");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ class_number: 8, board_code: "CBSE", parent_contact: "9000000456", school_name: "" }),
      expect.anything(),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("This mobile is already registered.");
  });
});
