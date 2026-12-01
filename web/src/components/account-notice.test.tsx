import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AccountNotice } from "./account-notice";

describe("AccountNotice", () => {
  it("tells a student waiting for consent what to do", () => {
    render(<AccountNotice studentStatus="awaiting_consent" />);
    expect(screen.getByText(/A parent needs to approve your account/)).toBeInTheDocument();
  });

  it("explains a paused account", () => {
    render(<AccountNotice studentStatus="paused" />);
    expect(screen.getByText(/paused/)).toBeInTheDocument();
  });

  it("covers accounts that are not students", () => {
    render(<AccountNotice studentStatus={null} />);
    expect(screen.getByText(/coming in a later step/)).toBeInTheDocument();
  });
});
