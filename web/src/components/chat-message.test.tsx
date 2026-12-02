import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ChatMessageView } from "./chat-message";

describe("ChatMessageView", () => {
  it("shows a reply with its mode and sources", () => {
    render(
      <ChatMessageView
        message={{
          key: "a",
          role: "tutor",
          text: "A **dataset** is a table. [P2]",
          mode: "socratic",
          status: "done",
          citations: [{ label: "P2", heading: "Data is recorded observations" }],
        }}
      />,
    );
    expect(screen.getByText("guide me", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("dataset").tagName).toBe("STRONG");
    expect(screen.getByText("P2 Data is recorded observations")).toBeInTheDocument();
  });

  it("shows helplines as phone links on a safety reply", () => {
    render(
      <ChatMessageView
        message={{
          key: "b",
          role: "tutor",
          text: "I'm worried about you.",
          mode: "explain",
          status: "done",
          blocked: true,
          helplines: [{ name: "CHILDLINE", phone: "1098", note: "Free, 24 hours" }],
        }}
      />,
    );
    expect(screen.getByRole("link", { name: "1098" })).toHaveAttribute("href", "tel:1098");
  });

  it("marks a failed reply as an alert and a streaming one as typing", () => {
    const { rerender } = render(
      <ChatMessageView message={{ key: "c", role: "tutor", text: "", mode: "explain", status: "streaming" }} />,
    );
    expect(screen.getByLabelText("tutor is typing")).toBeInTheDocument();
    rerender(
      <ChatMessageView
        message={{ key: "c", role: "tutor", text: "The tutor took too long.", mode: "explain", status: "error" }}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("The tutor took too long.");
  });
});
