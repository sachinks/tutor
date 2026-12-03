import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { TutorDock } from "./tutor-dock";

vi.mock("@/components/tutor-chat", () => ({
  TutorPanel: ({ onClose }: { onClose?: () => void }) => (
    <button type="button" onClick={onClose}>
      Close the tutor
    </button>
  ),
}));

describe("TutorDock", () => {
  it("opens the tutor as a sheet on small screens and closes it again", async () => {
    render(<TutorDock lessonId="l1" courseSlug="ai" />);
    const tutor = screen.getByRole("complementary", { name: "Tutor", hidden: true });
    expect(tutor.className).toContain("hidden"); // only the wide-screen column shows it before the button is tapped

    await userEvent.click(screen.getByRole("button", { name: "Ask the tutor" }));
    expect(tutor.className).toContain("fixed");
    expect(document.body.style.overflow).toBe("hidden"); // the chapter behind the sheet doesn't scroll

    await userEvent.click(screen.getByRole("button", { name: "Close the tutor" }));
    expect(tutor.className).not.toContain("fixed");
    expect(document.body.style.overflow).toBe("");
  });

  it("closes with Escape", async () => {
    render(<TutorDock lessonId="l1" courseSlug="ai" />);
    await userEvent.click(screen.getByRole("button", { name: "Ask the tutor" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("complementary", { name: "Tutor", hidden: true }).className).not.toContain("fixed");
  });
});
