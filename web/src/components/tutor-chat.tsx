"use client";

import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useEffect, useReducer, useRef, useState } from "react";

import { ChatMessageView } from "@/components/chat-message";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { ApiError } from "@/core/api";
import { ME_KEY } from "@/core/auth";
import { errorText } from "@/core/errors";
import { useCourse } from "@/core/learning";
import {
  chatReducer,
  type Conversation,
  initialChat,
  type Mode,
  MODES,
  startConversation,
  streamTurn,
  useLessonConversation,
  useTutorUsage,
} from "@/core/tutor";

const MAX_LENGTH = 500; // MessageIn.message maxLength

/** The AI tutor on a lesson page, for students whose course includes it. Everything else (consent, entitlement,
 * daily limit, quiz hint-only, safety) is decided by the server; this shows what it says. */
type PanelProps = { lessonId: string; courseSlug: string; quizOpen?: boolean };

export function TutorPanel({ lessonId, courseSlug, quizOpen = false }: PanelProps) {
  const course = useCourse(courseSlug);
  const available = course.data?.enrolled === true && course.data.includes_ai_tutor;
  const conversation = useLessonConversation(lessonId, available);
  const usage = useTutorUsage(available && conversation.data === null);

  if (!course.data || !course.data.includes_ai_tutor) return null;
  if (!available) {
    return (
      <Card>
        <p className="text-sm text-muted">The AI tutor comes with the full course. Enrol to ask it about this lesson.</p>
      </Card>
    );
  }
  if (conversation.isError) return <Notice tone="danger">{errorText(conversation.error)}</Notice>;
  if (conversation.data === undefined) return <Notice>loading the tutor…</Notice>;
  return (
    <TutorChat
      key={quizOpen ? "quiz-open" : "quiz-closed"}
      lessonId={lessonId}
      initial={conversation.data}
      initialLeft={usage.data?.left ?? null}
      quizOpen={quizOpen}
    />
  );
}

type ChatProps = { lessonId: string; initial: Conversation | null; initialLeft?: number | null; quizOpen?: boolean };

export function TutorChat({ lessonId, initial, initialLeft = null, quizOpen = false }: ChatProps) {
  const [state, dispatch] = useReducer(chatReducer, initial, (c) => {
    const loaded = c ? chatReducer(initialChat, { type: "load", conversation: c }) : { ...initialChat, left: initialLeft };
    return { ...loaded, hintOnly: quizOpen };
  });
  const [conversationId, setConversationId] = useState<string | null>(initial?.id ?? null);
  const [chosenMode, setMode] = useState<Mode>((initial?.mode as Mode | undefined) ?? "explain");
  // While the lesson's quiz is open the server answers with hints only; ask for exactly that, so the chat is honest.
  const mode: Mode = state.hintOnly ? "hint" : chosenMode;
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const turn = useRef(0);
  const end = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const sessionEnded = (e: unknown) => {
    if (e instanceof ApiError && e.status === 401) queryClient.setQueryData(ME_KEY, null);
  };

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "nearest" });
  }, [state.messages]);

  const outOfMessages = (state.left ?? initialLeft) === 0;

  async function send() {
    const text = draft.trim();
    if (!text || state.streaming || outOfMessages) return;
    setError(null);
    let id = conversationId;
    if (!id) {
      try {
        const created = await startConversation(lessonId, mode);
        id = created.id;
        setConversationId(id);
        dispatch({ type: "load", conversation: created });
      } catch (e) {
        sessionEnded(e);
        setError(errorText(e));
        return;
      }
    }
    setDraft("");
    turn.current += 1;
    dispatch({ type: "send", key: `t${turn.current}`, text, mode });
    abort.current = new AbortController();
    try {
      await streamTurn(id, text, mode, dispatch, abort.current.signal);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      sessionEnded(e);
      dispatch({ type: "error", message: errorText(e) });
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-mono text-sm text-muted">{"// ask the tutor"}</h2>
        <div className="flex items-center gap-3">
          {(state.left ?? initialLeft) !== null ? (
            <span className="font-mono text-xs text-muted">{state.left ?? initialLeft} left today</span>
          ) : null}
          {state.messages.length ? (
            <button
              type="button"
              onClick={() => {
                dispatch({ type: "reset" });
                setConversationId(null);
              }}
              disabled={state.streaming}
              className="font-mono text-xs text-muted hover:text-accent disabled:opacity-50"
            >
              new chat
            </button>
          ) : null}
        </div>
      </div>

      {state.messages.length ? (
        <div className="max-h-[28rem] space-y-4 overflow-y-auto pr-1" aria-live="polite">
          {state.messages.map((message) => (
            <ChatMessageView key={message.key} message={message} />
          ))}
          <div ref={end} />
        </div>
      ) : (
        <p className="text-sm text-muted">
          Ask anything about this lesson. The tutor answers from the lesson and shows where (P1, P2… are its
          passages).
        </p>
      )}

      {state.hintOnly ? (
        <p className="font-mono text-xs text-accent">
          Your quiz on this lesson is open, so the tutor gives hints only. Finish the quiz to unlock explain and guide
          me.
        </p>
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div role="radiogroup" aria-label="How should the tutor help?" className="flex flex-wrap gap-2">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={mode === m.value}
              onClick={() => setMode(m.value)}
              disabled={state.hintOnly && m.value !== "hint"}
              className={clsx(
                "rounded-md border px-3 py-1 font-mono text-xs transition",
                mode === m.value ? "border-accent text-accent" : "border-border text-muted hover:text-fg",
                "disabled:cursor-not-allowed disabled:opacity-40",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        <label className="sr-only" htmlFor={`tutor-${lessonId}`}>
          Your question
        </label>
        <textarea
          id={`tutor-${lessonId}`}
          value={draft}
          maxLength={MAX_LENGTH}
          rows={2}
          disabled={outOfMessages}
          placeholder={outOfMessages ? "You've used today's tutor messages. Come back tomorrow!" : "Type your question…"}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
          className="w-full resize-y rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-accent disabled:opacity-50"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-xs text-muted">
            {draft.length}/{MAX_LENGTH} · Enter to send, Shift+Enter for a new line
          </span>
          <Button type="submit" disabled={!draft.trim() || state.streaming || outOfMessages}>
            {state.streaming ? "answering…" : "ask"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
