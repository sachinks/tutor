import { describe, expect, it } from "vitest";

import { chatReducer, initialChat, type ChatState, type TutorFinal } from "./tutor";

const final: TutorFinal = {
  message_id: 7,
  text: "A dataset is a table of records. [P2]",
  mode: "explain",
  blocked: false,
  off_topic: false,
  citations: [{ label: "P2", heading: "Data is recorded observations" }],
};

function sent(state: ChatState = { ...initialChat, left: 10 }) {
  return chatReducer(state, { type: "send", key: "k1", text: "What is a dataset?", mode: "explain" });
}

describe("chatReducer", () => {
  it("adds the question and an empty streaming reply", () => {
    const s = sent();
    expect(s.streaming).toBe(true);
    expect(s.messages.map((m) => [m.role, m.status])).toEqual([
      ["student", "done"],
      ["tutor", "streaming"],
    ]);
  });

  it("appends deltas, then the final text replaces them and uses one message", () => {
    let s = sent();
    s = chatReducer(s, { type: "delta", text: "A data" });
    s = chatReducer(s, { type: "delta", text: "set is" });
    expect(s.messages[1]?.text).toBe("A dataset is");
    s = chatReducer(s, { type: "final", final: { ...final, text: "Safe final text" } });
    expect(s.messages[1]).toMatchObject({ text: "Safe final text", status: "done", citations: final.citations });
    expect(s.streaming).toBe(false);
    expect(s.left).toBe(9);
  });

  it("an error keeps the daily allowance (the message is refunded)", () => {
    const s = chatReducer(sent(), { type: "error", message: "The tutor is unavailable right now." });
    expect(s.messages[1]).toMatchObject({ status: "error", text: "The tutor is unavailable right now." });
    expect(s.left).toBe(10);
    expect(s.streaming).toBe(false);
  });

  it("notices when the server switches to hints during an open quiz", () => {
    const s = chatReducer(sent(), { type: "meta", mode: "hint", requested: "explain" });
    expect(s.hintOnly).toBe(true);
    expect(s.messages[1]?.mode).toBe("hint");
    expect(chatReducer(sent(), { type: "meta", mode: "hint", requested: "hint" }).hintOnly).toBe(false);
  });

  it("keeps hint-only when the first question creates the chat, and on new chat (bug found by e2e in CI)", () => {
    const quizOpen = { ...initialChat, left: 50, hintOnly: true };
    const conversation = {
      id: "c1",
      lesson_id: "l1",
      lesson_title: "What is data?",
      mode: "hint",
      created_at: "",
      last_message_at: "",
      usage: { used: 0, limit: 50, left: 50 },
      messages: [],
    };
    expect(chatReducer(quizOpen, { type: "load", conversation }).hintOnly).toBe(true);
    expect(chatReducer(quizOpen, { type: "reset" }).hintOnly).toBe(true);
  });

  it("stays hint-only after a hint reply while the quiz is open (bug found in visual testing)", () => {
    const quizOpen = { ...sent(), hintOnly: true };
    expect(chatReducer(quizOpen, { type: "meta", mode: "hint", requested: "hint" }).hintOnly).toBe(true);
  });

  it("loads a stored conversation with today's allowance", () => {
    const s = chatReducer(initialChat, {
      type: "load",
      conversation: {
        id: "c1",
        lesson_id: "l1",
        lesson_title: "What is data?",
        mode: "explain",
        created_at: "2026-12-02T10:00:00Z",
        last_message_at: "2026-12-02T10:01:00Z",
        usage: { used: 3, limit: 50, left: 47 },
        messages: [
          { id: 1, role: "student", text: "Hi", mode: "explain", blocked: false, off_topic: false, citations: [], created_at: "" },
          { id: 2, role: "tutor", text: "Hello", mode: "explain", blocked: false, off_topic: false, citations: [], created_at: "" },
        ],
      },
    });
    expect(s.left).toBe(47);
    expect(s.messages.map((m) => m.role)).toEqual(["student", "tutor"]);
  });
});
