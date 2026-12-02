import clsx from "clsx";

import { RichText } from "@/components/rich-text";
import { type ChatMessage, MODES } from "@/core/tutor";

const modeLabel = (mode: string) => MODES.find((m) => m.value === mode)?.label ?? mode;

/** One chat bubble. Tutor replies show their sources ([P#] = passage in this lesson) and, for safety replies,
 * helplines the student can call. */
export function ChatMessageView({ message }: { message: ChatMessage }) {
  if (message.role === "student") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-lg border border-border bg-bg/60 px-4 py-2 text-sm">
          <RichText text={message.text} />
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <p className="font-mono text-xs text-muted">
        <span className="text-accent">tutor</span> · {modeLabel(message.mode)}
      </p>
      <div
        className={clsx(
          "space-y-2 text-sm",
          message.status === "error" && "text-danger",
          message.blocked && "rounded-md border border-border p-3",
        )}
        role={message.status === "error" ? "alert" : undefined}
      >
        {message.text ? <RichText text={message.text} /> : null}
        {message.status === "streaming" ? <span aria-label="tutor is typing" className="cursor font-mono text-accent" /> : null}
      </div>

      {message.helplines?.length ? (
        <ul className="space-y-1 rounded-md border border-accent p-3 text-sm">
          {message.helplines.map((h) => (
            <li key={h.phone}>
              {h.name}:{" "}
              <a href={`tel:${h.phone}`} className="font-mono font-semibold text-accent underline">
                {h.phone}
              </a>
              {h.note ? <span className="text-muted"> · {h.note}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}

      {message.citations?.length ? (
        <p className="flex flex-wrap gap-2 font-mono text-xs text-muted">
          <span>sources:</span>
          {message.citations.map((c) => (
            <span key={c.label} title={c.heading} className="rounded border border-border px-1.5">
              {c.label} {c.heading}
            </span>
          ))}
        </p>
      ) : null}
      {message.offTopic ? <p className="text-xs text-muted">That question is outside this lesson.</p> : null}
      {message.personalDataHidden ? (
        <p className="text-xs text-muted">Personal details in your message were hidden before the tutor saw it.</p>
      ) : null}
    </div>
  );
}
