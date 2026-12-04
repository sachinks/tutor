"use client";

import { useEffect, useRef } from "react";

import { ChatTranscript } from "@/components/chat-transcript";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { errorText } from "@/core/errors";
import { formatDay } from "@/core/format";
import { useChildTutor } from "@/core/parent";

const STATUS: Record<string, string> = {
  open: "Our team will look at this",
  reviewed: "Reviewed by our team",
  closed: "Closed by our team",
};

/** The AI tutor part of a child's page (P6; D13, D64): topics without text, serious flags in full. */
export function ChildTutor({ childId, name }: { childId: string; name: string }) {
  const tutor = useChildTutor(childId);
  const section = useRef<HTMLElement>(null);
  const loaded = !!tutor.data;
  // An alert links here (#ai-tutor) before this part has loaded, so the browser can't jump to it on its own.
  useEffect(() => {
    if (loaded && window.location.hash === "#ai-tutor") section.current?.scrollIntoView({ block: "start" });
  }, [loaded]);
  if (tutor.isError) return <Notice tone="danger">{errorText(tutor.error)}</Notice>;
  if (!tutor.data) return null;
  const { topics, flagged, days } = tutor.data;

  return (
    <section ref={section} id="ai-tutor" aria-label="AI tutor" className="scroll-mt-6 space-y-3">
      <h2 className="font-heading text-xl font-semibold">AI tutor</h2>

      {flagged.map((chat) => (
        <Card key={chat.conversation_id} className="space-y-4 border-warn">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={chat.severity === "critical" ? "danger" : "warn"}>{chat.categories.join(", ")}</Badge>
              <span className="text-sm text-muted">
                {chat.lesson_title} · {formatDay(chat.flagged_at)}
              </span>
            </div>
            <p className="text-fg-soft">
              Something {name} wrote to the tutor needs a grown-up&apos;s attention, so you can read this whole chat.
              The tutor stopped and pointed {name} to a trusted adult. {STATUS[chat.status] ?? ""}.
            </p>
          </div>
          <ChatTranscript messages={chat.messages} studentName={name} />
          <p className="text-sm text-muted">
            A calm talk helps more than questions all at once. If you think {name} is in danger, call 112. Childline
            India: 1098.
          </p>
        </Card>
      ))}

      <Card>
        {topics.length ? (
          <>
            <p className="mb-3 text-sm text-muted">
              What {name} asked about in the last {days} days. You see topics, not the conversations.
            </p>
            <ul className="divide-y divide-border">
              {topics.map((t) => (
                <li key={`${t.course_title}-${t.lesson_title}`} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0">
                  <span className="min-w-0">
                    <span className="block truncate">{t.lesson_title}</span>
                    <span className="text-sm text-muted">
                      {t.course_title} · last {formatDay(t.last_at)}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold">
                    {t.questions} {t.questions === 1 ? "question" : "questions"}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-fg-soft">
            {name} hasn&apos;t asked the tutor anything in the last {days} days.
          </p>
        )}
      </Card>
    </section>
  );
}
