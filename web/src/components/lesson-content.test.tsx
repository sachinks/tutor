import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { LessonContent } from "./lesson-content";

describe("LessonContent", () => {
  it("renders headings, text, examples and image placeholders, and skips unknown blocks", () => {
    render(
      <LessonContent
        sections={[
          {
            heading: "Features and labels",
            blocks: [
              { type: "text", text: "Colour is a **feature**." },
              { type: "example", text: "Weight: 120 g" },
              { type: "image", alt: "a fruit table" },
              { type: "video", text: "unsupported" },
            ],
          },
        ]}
      />,
    );
    expect(screen.getByRole("heading", { name: /Features and labels/ })).toBeInTheDocument();
    expect(screen.getByText("feature")).toBeInTheDocument();
    expect(screen.getByText("Example")).toBeInTheDocument();
    expect(screen.getByText("[image: a fruit table]")).toBeInTheDocument();
    expect(screen.queryByText("unsupported")).not.toBeInTheDocument();
  });
});
