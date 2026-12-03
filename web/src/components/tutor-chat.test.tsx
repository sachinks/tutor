import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as rtlRender, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/core/api";
import * as tutor from "@/core/tutor";

import { TutorChat } from "./tutor-chat";

const conversation: tutor.Conversation = {
  id: "c1",
  lesson_id: "l1",
  lesson_title: "What is data?",
  mode: "explain",
  created_at: "",
  last_message_at: "",
  usage: { used: 0, limit: 50, left: 50 },
  messages: [],
};

const render = (ui: React.ReactElement) =>
  rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("TutorChat", () => {
  it("starts a chat on the first question and shows the streamed reply", async () => {
    const start = vi.spyOn(tutor, "startConversation").mockResolvedValue(conversation);
    const stream = vi.spyOn(tutor, "streamTurn").mockImplementation(async (_id, _text, _mode, dispatch) => {
      dispatch({ type: "meta", mode: "socratic", requested: "socratic" });
      dispatch({ type: "delta", text: "Look at " });
      dispatch({
        type: "final",
        final: { message_id: 1, text: "Look at the table. [P1]", mode: "socratic", blocked: false, off_topic: false, citations: [{ label: "P1", heading: "Data" }] },
      });
    });
    render(<TutorChat lessonId="l1" initial={null} />);
    await userEvent.click(screen.getByRole("radio", { name: "Guide me" }));
    await userEvent.type(screen.getByLabelText("Your question"), "What is a dataset?{Enter}");

    expect(start).toHaveBeenCalledWith("l1", "socratic");
    expect(stream).toHaveBeenCalledWith("c1", "What is a dataset?", "socratic", expect.any(Function), expect.any(AbortSignal));
    expect(await screen.findByText("Look at the table. [P1]")).toBeInTheDocument();
    expect(screen.getByText("What is a dataset?")).toBeInTheDocument();
    expect(screen.getByText(/49 questions left today/)).toBeInTheDocument();
    expect(screen.getByLabelText("Your question")).toHaveValue("");
  });

  it("shows the server's refusal as a failed reply", async () => {
    vi.spyOn(tutor, "streamTurn").mockRejectedValue(
      new ApiError(429, "daily_limit_reached", "You've used today's 50 tutor messages. Come back tomorrow!"),
    );
    render(<TutorChat lessonId="l1" initial={conversation} />);
    await userEvent.type(screen.getByLabelText("Your question"), "Hi{Enter}");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Come back tomorrow!"));
  });

  it("shows today's allowance before the first question", () => {
    render(<TutorChat lessonId="l1" initial={null} initialLeft={44} />);
    expect(screen.getByText(/44 questions left today/)).toBeInTheDocument();
  });

  it("can't send when today's messages are used up", () => {
    render(<TutorChat lessonId="l1" initial={{ ...conversation, usage: { used: 50, limit: 50, left: 0 } }} />);
    expect(screen.getByText("That's all your questions for today")).toBeInTheDocument();
    expect(screen.queryByLabelText("Your question")).not.toBeInTheDocument(); // no box to type into
    expect(screen.queryByRole("button", { name: "Ask" })).not.toBeInTheDocument();
  });

  it("starts in hint-only mode when the lesson's quiz is already open", async () => {
    const stream = vi.spyOn(tutor, "streamTurn").mockResolvedValue();
    render(<TutorChat lessonId="l1" initial={conversation} quizOpen />);
    expect(screen.getByText(/Hints only/)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Explain" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Hint" })).toHaveAttribute("aria-checked", "true");
    await userEvent.type(screen.getByLabelText("Your question"), "Q1?{Enter}");
    expect(stream).toHaveBeenCalledWith("c1", "Q1?", "hint", expect.any(Function), expect.any(AbortSignal));
  });

  it("tells the student when the open quiz limits the tutor to hints", async () => {
    vi.spyOn(tutor, "streamTurn").mockImplementation(async (_id, _text, _mode, dispatch) => {
      dispatch({ type: "meta", mode: "hint", requested: "explain" });
      dispatch({ type: "final", final: { message_id: 2, text: "Hint: reread P1.", mode: "hint", blocked: false, off_topic: false, citations: [] } });
    });
    render(<TutorChat lessonId="l1" initial={conversation} />);
    await userEvent.type(screen.getByLabelText("Your question"), "Answer to Q1?{Enter}");
    expect(await screen.findByText(/Hints only/)).toBeInTheDocument();
  });
});
