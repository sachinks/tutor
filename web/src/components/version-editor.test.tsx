import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as rtlRender, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as studio from "@/core/studio";

import { VersionEditor } from "./version-editor";

const base: studio.Version = {
  id: "v1",
  lesson_id: "l1",
  lesson_title: "SI units",
  course_title: "Physics · Class 11",
  version_no: 2,
  status: "draft",
  author: "Arun Author",
  reviewer: null,
  is_ai_draft: false,
  sections: [{ heading: "Units", text: "Old text" }],
  live_sections: [{ heading: "Units", text: "Live text" }],
  comments: [],
  allowed: { edit: true, submit: true, review: false, publish: false },
  checklist: ["Facts", "Level", "Skills", "No answers"],
};

const render = (ui: React.ReactElement) =>
  rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

beforeEach(() => {
  vi.restoreAllMocks();
});

function mockMutation(mutate = vi.fn()) {
  return { mutate, isPending: false, error: null } as unknown as ReturnType<typeof studio.useSaveVersion>;
}

describe("VersionEditor", () => {
  it("fills a section from the AI draft and marks the version AI-assisted", async () => {
    const assist = vi.fn((_body, opts: { onSuccess: (o: { text: string }) => void }) => opts.onSuccess({ text: "AI text" }));
    vi.spyOn(studio, "useAssist").mockReturnValue(mockMutation(assist) as never);
    render(<VersionEditor version={base} />);
    await userEvent.type(screen.getByLabelText("Notes for the AI (optional)"), "a cricket example");
    await userEvent.click(screen.getByRole("button", { name: "Draft with AI" }));
    expect(assist.mock.calls[0]?.[0]).toEqual({ heading: "Units", notes: "a cricket example" });
    expect(screen.getByLabelText("Text")).toHaveValue("AI text");
    expect(screen.getByText("AI-assisted draft")).toBeInTheDocument();
  });

  it("lets a reviewer approve only after every check is ticked", async () => {
    const review = vi.fn();
    vi.spyOn(studio, "useReviewVersion").mockReturnValue(mockMutation(review) as never);
    const inReview = { ...base, status: "in_review", allowed: { edit: false, submit: false, review: true, publish: false } };
    render(<VersionEditor version={inReview} />);
    expect(screen.queryByLabelText("Text")).not.toBeInTheDocument(); // read-only for the reviewer
    const approve = screen.getByRole("button", { name: "Approve" });
    expect(approve).toBeDisabled();
    for (const box of screen.getAllByRole("checkbox")) await userEvent.click(box);
    await userEvent.click(approve);
    expect(review.mock.calls[0]?.[0]).toEqual({ decision: "approve", comment: "", checklist: [true, true, true, true] });
  });

  it("asks for a comment before requesting changes", async () => {
    const review = vi.fn();
    vi.spyOn(studio, "useReviewVersion").mockReturnValue(mockMutation(review) as never);
    render(<VersionEditor version={{ ...base, status: "in_review", allowed: { edit: false, submit: false, review: true, publish: false } }} />);
    const ask = screen.getByRole("button", { name: "Request changes" });
    expect(ask).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Comment for the author"), "Add an example");
    await userEvent.click(ask);
    expect(review.mock.calls[0]?.[0]).toMatchObject({ decision: "request_changes", comment: "Add an example" });
  });
});
