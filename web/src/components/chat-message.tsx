import clsx from "clsx";

import { RichText } from "@/components/rich-text";
import { withCitationMarks } from "@/core/citations";
import { type ChatMessage, MODES } from "@/core/tutor";

const modeLabel = (mode: string) => MODES.find((m) => m.value === mode)?.label ?? mode;

/** One chat bubble. Tutor replies show their sources as numbered chips, matched by superscript numbers in the text
 * where the tutor cited a passage ([P#] in the raw reply, D57), and, for safety replies, helplines to call. */
export function ChatMessageView({ message }: { message: ChatMessage }) {
  if (message.role === "student") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-[15px] leading-relaxed text-accent-fg">
          <RichText text={message.text} />
        </div>
      </div>
    );
  }
  const shown = withCitationMarks(message.text, message.citations);
  return (
    <div className="max-w-[92%] space-y-2">
      <p className="text-xs font-semibold text-muted">Tutor · {modeLabel(message.mode)}</p>
      <div
        className={clsx(
          "space-y-2 rounded-2xl rounded-bl-md px-4 py-3 text-[15px] leading-relaxed",
          message.status === "error" ? "bg-danger-soft text-danger" : "bg-subtle",
          message.blocked && "border border-border-strong",
        )}
        role={message.status === "error" ? "alert" : undefined}
      >
        {shown ? <RichText text={shown} /> : null}
        {message.status === "streaming" ? (
          <span aria-label="tutor is typing" className="typing inline-flex">
            <span />
            <span />
            <span />
          </span>
        ) : null}
      </div>

      {message.helplines?.length ? (
        <ul className="space-y-1 rounded-xl border border-accent bg-accent-soft p-3 text-sm">
          {message.helplines.map((h) => (
            <li key={h.phone}>
              {h.name}:{" "}
              <a href={`tel:${h.phone}`} className="font-semibold text-accent-hover underline">
                {h.phone}
              </a>
              {h.note ? <span className="text-muted"> · {h.note}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}

      {message.citations?.length ? (
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <span>Sources:</span>
          {message.citations.map((c, i) => (
            <span key={c.label} className="rounded-full bg-subtle px-2 py-0.5 text-fg-soft">
              <span className="font-semibold text-accent">{i + 1}</span> {c.heading || c.label}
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
