"use client";

import { useQuery } from "@tanstack/react-query";

import { api, ApiError, type ApiErrorBody, unwrap } from "./api";
import type { components } from "./api-schema";
import { readSse } from "./sse";

export type Mode = "explain" | "socratic" | "hint";
export const MODES: { value: Mode; label: string }[] = [
  { value: "explain", label: "Explain" },
  { value: "socratic", label: "Guide me" },
  { value: "hint", label: "Hint" },
];
export type Conversation = components["schemas"]["ConversationDetailOut"];
export type Citation = { label: string; heading: string };
export type Helpline = { name: string; phone: string; note?: string };

/** The `final` event: the stored answer. Its text is authoritative and replaces what was streamed (safety guard). */
export type TutorFinal = {
  message_id: number;
  text: string;
  mode: Mode;
  blocked: boolean;
  replaced?: boolean;
  off_topic: boolean;
  citations: Citation[];
  helplines?: Helpline[];
  personal_data_hidden?: boolean;
};

export type ChatMessage = {
  key: string;
  role: "student" | "tutor";
  text: string;
  mode: Mode;
  status: "streaming" | "done" | "error";
  blocked?: boolean;
  offTopic?: boolean;
  citations?: Citation[];
  helplines?: Helpline[];
  personalDataHidden?: boolean;
};

export type ChatState = { messages: ChatMessage[]; streaming: boolean; left: number | null; hintOnly: boolean };

export type ChatAction =
  | { type: "load"; conversation: Conversation }
  | { type: "send"; key: string; text: string; mode: Mode }
  | { type: "meta"; mode: Mode; requested: Mode }
  | { type: "delta"; text: string }
  | { type: "final"; final: TutorFinal }
  | { type: "error"; message: string }
  | { type: "reset" };

export const initialChat: ChatState = { messages: [], streaming: false, left: null, hintOnly: false };

function updateLast(state: ChatState, change: (m: ChatMessage) => ChatMessage): ChatMessage[] {
  const last = state.messages.at(-1);
  if (!last || last.role !== "tutor") return state.messages;
  return [...state.messages.slice(0, -1), change(last)];
}

/** All chat state changes in one pure function, so the streaming rules are unit-tested without a server. */
export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "load":
      // Keep hintOnly: loading the chat the server just created (first question) must not unlock the other modes
      // while the lesson's quiz is open (bug found by the e2e tests in CI).
      return {
        ...initialChat,
        hintOnly: state.hintOnly,
        left: action.conversation.usage.left,
        messages: (action.conversation.messages ?? []).map((m) => ({
          key: `m${m.id}`,
          role: m.role === "student" ? "student" : "tutor",
          text: m.text,
          mode: m.mode as Mode,
          status: "done",
          blocked: m.blocked,
          offTopic: m.off_topic,
          citations: m.citations as Citation[],
        })),
      };
    case "send":
      return {
        ...state,
        streaming: true,
        messages: [
          ...state.messages,
          { key: `${action.key}-q`, role: "student", text: action.text, mode: action.mode, status: "done" },
          { key: `${action.key}-a`, role: "tutor", text: "", mode: action.mode, status: "streaming" },
        ],
      };
    case "meta":
      // The server switches to hints while a quiz on this lesson is open (it never gives quiz answers). Only ever
      // switch hint-only on here: a hint reply to a hint request says nothing about the quiz being closed.
      return {
        ...state,
        hintOnly: state.hintOnly || (action.mode === "hint" && action.requested !== "hint"),
        messages: updateLast(state, (m) => ({ ...m, mode: action.mode })),
      };
    case "delta":
      return { ...state, messages: updateLast(state, (m) => ({ ...m, text: m.text + action.text })) };
    case "final":
      return {
        ...state,
        streaming: false,
        left: state.left === null ? null : Math.max(0, state.left - 1),
        messages: updateLast(state, (m) => ({
          ...m,
          text: action.final.text,
          mode: action.final.mode,
          status: "done",
          blocked: action.final.blocked,
          offTopic: action.final.off_topic,
          citations: action.final.citations,
          helplines: action.final.helplines,
          personalDataHidden: action.final.personal_data_hidden,
        })),
      };
    case "error":
      // A failed turn isn't stored and the message goes back to the daily limit, so `left` is unchanged.
      return {
        ...state,
        streaming: false,
        messages: updateLast(state, (m) => ({ ...m, text: action.message, status: "error" })),
      };
    case "reset":
      return { ...initialChat, left: state.left, hintOnly: state.hintOnly }; // a new chat doesn't close the quiz
  }
}

/** The student's latest chat on this lesson, with its messages and today's usage; null when there is none yet. */
export function useLessonConversation(lessonId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["tutor", lessonId],
    enabled,
    staleTime: Infinity,
    queryFn: async () => {
      const list = unwrap(await api.GET("/api/v1/tutor/conversations", { params: { query: { lesson_id: lessonId } } }));
      const latest = list[0];
      if (!latest) return null;
      return unwrap(
        await api.GET("/api/v1/tutor/conversations/{conversation_id}", {
          params: { path: { conversation_id: latest.id } },
        }),
      );
    },
  });
}

/** Today's tutor allowance, for the chat header before the student's first question on a lesson. */
export function useTutorUsage(enabled: boolean) {
  return useQuery({
    queryKey: ["tutor", "usage"],
    enabled,
    queryFn: async () => unwrap(await api.GET("/api/v1/tutor/usage")),
  });
}

export async function startConversation(lessonId: string, mode: Mode): Promise<Conversation> {
  return unwrap(await api.POST("/api/v1/tutor/conversations", { body: { lesson_id: lessonId, mode } }));
}

/** Sends one message and dispatches the reply's events as they stream in. Checks that fail before the stream starts
 * (entitlement, daily limit, tutor switched off) come back as the usual JSON error and are thrown as ApiError. */
export async function streamTurn(
  conversationId: string,
  message: string,
  mode: Mode,
  dispatch: (action: ChatAction) => void,
  signal?: AbortSignal,
): Promise<void> {
  const { response, error } = await api.POST("/api/v1/tutor/conversations/{conversation_id}/messages", {
    params: { path: { conversation_id: conversationId } },
    body: { message, mode },
    parseAs: "stream",
    signal,
  });
  if (!response.ok || !response.body) {
    const body = (typeof error === "object" && error !== null ? error : {}) as Partial<ApiErrorBody>;
    throw new ApiError(
      response.status,
      body.error?.code ?? "tutor_unavailable",
      body.error?.message ?? "The tutor is unavailable right now. Please try again in a little while.",
    );
  }
  let finished = false;
  await readSse(response.body, ({ event, data }) => {
    const payload = JSON.parse(data) as Record<string, unknown>;
    if (event === "meta") dispatch({ type: "meta", mode: payload.mode as Mode, requested: mode });
    else if (event === "delta") dispatch({ type: "delta", text: String(payload.text ?? "") });
    else if (event === "final") {
      finished = true;
      dispatch({ type: "final", final: payload as unknown as TutorFinal });
    } else if (event === "error") {
      finished = true;
      dispatch({ type: "error", message: String(payload.message ?? "The tutor is unavailable right now.") });
    }
  });
  if (!finished) dispatch({ type: "error", message: "The reply was cut off. Please try again." });
}
