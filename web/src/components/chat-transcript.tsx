import clsx from "clsx";

import { RichText } from "@/components/rich-text";
import { formatDate } from "@/core/format";

/** Passage markers ([P2]) only mean something next to the lesson; a read-only transcript drops them. */
const withoutMarks = (text: string) => text.replace(/\s?\[P\d+\]/g, "");

type Message = { role: string; text: string; created_at: string; flagged: boolean };

/** A whole tutor chat, read-only: for a parent (flagged chats only) and for operations (D13, D64). */
export function ChatTranscript({ messages, studentName }: { messages: Message[]; studentName: string }) {
  return (
    <ol className="space-y-3" aria-label="Chat">
      {messages.map((m, i) => (
        <li key={i} className={clsx("flex", m.role === "student" ? "justify-end" : "justify-start")}>
          <div
            className={clsx(
              "max-w-[85%] rounded-xl px-3 py-2",
              m.role === "student" ? "bg-accent-soft text-fg" : "border border-border bg-surface",
              m.flagged && "ring-2 ring-warn",
            )}
          >
            <p className="text-xs text-muted">
              {m.role === "student" ? studentName : "AI tutor"} · {formatDate(m.created_at)}
              {m.flagged ? <span className="ml-2 font-semibold text-warn">Flagged</span> : null}
            </p>
            <div className="mt-1 space-y-2">
              <RichText text={withoutMarks(m.text)} />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
