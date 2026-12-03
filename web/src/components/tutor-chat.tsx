"use client";

import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useEffect, useReducer, useRef, useState } from "react";

import { ChatMessageView } from "@/components/chat-message";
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

/** The AI tutor beside a chapter, for students whose course includes it. Everything else (consent, entitlement,
 * daily limit, quiz hint-only, safety) is decided by the server; this shows what it says. Fills its container
 * (TutorDock): a header, the conversation, and the question box at the bottom. */
type PanelProps = { lessonId: string; courseSlug: string; quizOpen?: boolean; onClose?: () => void };

export function TutorPanel({ lessonId, courseSlug, quizOpen = false, onClose }: PanelProps) {
  const course = useCourse(courseSlug);
  const available = course.data?.enrolled === true && course.data.includes_ai_tutor;
  const conversation = useLessonConversation(lessonId, available);
  const usage = useTutorUsage(available && conversation.data === null);

  if (!course.data || !course.data.includes_ai_tutor) return null;
  if (!available) {
    return (
      <>
        <PanelHeader subtitle="Comes with the full course" onClose={onClose} />
        <CenteredState title="Stuck on something?">
          <p>The AI tutor comes with the full course.</p>
          <p>Enrol to ask it about any part of this chapter, get step-by-step guidance, and hints during quizzes.</p>
          <p className="text-sm text-muted">Reading and the free lessons stay open to you.</p>
        </CenteredState>
      </>
    );
  }
  if (conversation.isError) {
    return (
      <>
        <PanelHeader onClose={onClose} />
        <div className="p-4">
          <Notice tone="danger">{errorText(conversation.error)}</Notice>
        </div>
      </>
    );
  }
  if (conversation.data === undefined) {
    return (
      <>
        <PanelHeader onClose={onClose} />
        <div className="p-4">
          <Notice>Loading the tutor…</Notice>
        </div>
      </>
    );
  }
  return (
    <TutorChat
      key={quizOpen ? "quiz-open" : "quiz-closed"}
      lessonId={lessonId}
      initial={conversation.data}
      initialLeft={usage.data?.left ?? null}
      quizOpen={quizOpen}
      onClose={onClose}
    />
  );
}

function PanelHeader({ subtitle, onClose, children }: { subtitle?: string; onClose?: () => void; children?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
      <div className="min-w-0">
        <h2 className="font-heading text-[17px] font-semibold">Ask the tutor</h2>
        {subtitle ? <p className="text-sm text-muted">{subtitle}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {children}
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close the tutor"
            className="grid size-11 place-items-center rounded-lg bg-subtle text-fg lg:hidden"
          >
            <svg aria-hidden width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 4l10 10M14 4L4 14" />
            </svg>
          </button>
        ) : null}
      </div>
    </div>
  );
}

function CenteredState({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 overflow-y-auto px-6 py-8 text-center">
      <svg aria-hidden width="40" height="40" viewBox="0 0 44 44" fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinejoin="round">
        <path d="M8 9h28v19H18l-8 6v-6H8z" />
        <path d="M16 18h12M16 23h7" />
      </svg>
      <p className="font-heading text-lg font-semibold">{title}</p>
      <div className="space-y-2 text-[15px] leading-relaxed text-fg-soft">{children}</div>
    </div>
  );
}

type ChatProps = {
  lessonId: string;
  initial: Conversation | null;
  initialLeft?: number | null;
  quizOpen?: boolean;
  onClose?: () => void;
};

export function TutorChat({ lessonId, initial, initialLeft = null, quizOpen = false, onClose }: ChatProps) {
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

  const left = state.left ?? initialLeft;
  const outOfMessages = left === 0;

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

  const subtitle = [quizOpen ? "Quiz in progress" : "About this chapter", left !== null ? `${left} questions left today` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <PanelHeader subtitle={subtitle} onClose={onClose}>
        {state.messages.length ? (
          <button
            type="button"
            onClick={() => {
              dispatch({ type: "reset" });
              setConversationId(null);
            }}
            disabled={state.streaming}
            className="min-h-9 shrink-0 rounded-lg border border-border px-3 text-sm whitespace-nowrap text-fg hover:border-accent hover:text-accent disabled:opacity-50"
          >
            New chat
          </button>
        ) : null}
      </PanelHeader>

      <div role="radiogroup" aria-label="How should the tutor help?" className="flex gap-1.5 px-4 pt-3">
        {MODES.map((m) => (
          <button
            key={m.value}
            type="button"
            role="radio"
            aria-checked={mode === m.value}
            onClick={() => setMode(m.value)}
            disabled={state.hintOnly && m.value !== "hint"}
            className={clsx(
              "min-h-9 flex-1 rounded-lg border text-sm transition",
              mode === m.value
                ? "border-accent bg-accent-soft font-semibold text-accent-hover"
                : "border-border text-fg hover:border-accent",
              "disabled:cursor-not-allowed disabled:opacity-40",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      {state.hintOnly ? (
        <p className="mx-4 mt-3 rounded-lg bg-warn-soft px-3 py-2 text-sm leading-relaxed text-warn">
          Hints only while your quiz on this chapter is open. The tutor won&apos;t give the answers; finish the quiz
          to unlock Explain and Guide me.
        </p>
      ) : null}

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
        {state.messages.length ? (
          state.messages.map((message) => <ChatMessageView key={message.key} message={message} />)
        ) : (
          <p className="text-[15px] leading-relaxed text-muted">
            Ask anything about this chapter. The tutor answers only from your lessons and shows where each answer
            comes from.
          </p>
        )}
        <div ref={end} />
      </div>

      {error ? (
        <div className="px-4 pb-2">
          <Notice tone="danger">{error}</Notice>
        </div>
      ) : null}

      {outOfMessages ? (
        <div className="space-y-1 border-t border-border px-4 py-4 text-center">
          <p className="font-heading font-semibold">That&apos;s all your questions for today</p>
          <p className="text-sm text-fg-soft">
            Great effort. The tutor is back after midnight; you can keep reading and take quizzes now.
          </p>
        </div>
      ) : (
        <form
          className="space-y-2 border-t border-border px-4 pt-3 pb-4"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <label className="sr-only" htmlFor={`tutor-${lessonId}`}>
            Your question
          </label>
          <div className="flex items-end gap-2">
            <textarea
              id={`tutor-${lessonId}`}
              value={draft}
              maxLength={MAX_LENGTH}
              rows={2}
              placeholder={state.hintOnly ? "Which part are you stuck on?" : "Ask anything about this chapter…"}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              className="min-w-0 flex-1 resize-none rounded-xl border border-border-strong bg-surface px-3 py-2.5 text-base text-fg outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft"
            />
            <button
              type="submit"
              aria-label={state.streaming ? "Answering…" : "Ask"}
              disabled={!draft.trim() || state.streaming}
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 10h13M11 5l5 5-5 5" />
              </svg>
            </button>
          </div>
          <p className="text-xs text-muted">
            {draft.length}/{MAX_LENGTH} · Enter to send, Shift+Enter for a new line
          </p>
        </form>
      )}
    </>
  );
}
