"use client";

import clsx from "clsx";
import { useEffect, useRef, useState } from "react";

import { TutorPanel } from "@/components/tutor-chat";

/** Where the tutor lives (D49): a column beside the chapter on wide screens, and on phones and tablets a sheet
 * that slides up over the text from an "Ask the tutor" button and closes back to the same place. One instance,
 * so the conversation is the same whichever way it is shown. */
export function TutorDock({ lessonId, courseSlug, quizOpen = false }: { lessonId: string; courseSlug: string; quizOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  const sheet = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // the text behind the sheet must not scroll
    sheet.current?.focus(); // keyboard and screen-reader users land in the sheet they just opened
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={clsx(
          "fixed right-4 bottom-5 z-30 inline-flex min-h-13 items-center gap-2 rounded-full bg-accent px-5 font-semibold text-accent-fg shadow-[var(--shadow)] hover:bg-accent-hover lg:hidden",
          open && "hidden",
        )}
      >
        <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
          <path d="M3 4h14v9H8l-4 3v-3H3z" />
        </svg>
        Ask the tutor
      </button>
      {open ? <div aria-hidden className="fixed inset-0 z-40 bg-black/45 lg:hidden" onClick={() => setOpen(false)} /> : null}
      <aside
        ref={sheet}
        aria-label="Tutor"
        tabIndex={-1}
        className={clsx(
          "z-50 flex-col overflow-hidden bg-surface outline-none",
          "lg:sticky lg:top-6 lg:flex lg:h-[calc(100dvh-7.5rem)] lg:min-h-[32rem] lg:rounded-xl lg:border lg:border-border",
          open ? "fixed inset-x-0 bottom-0 flex h-[85dvh] rounded-t-2xl shadow-[var(--shadow)]" : "hidden",
        )}
      >
        <div className="flex justify-center pt-2 lg:hidden">
          <span aria-hidden className="h-1.5 w-10 rounded-full bg-border-strong" />
        </div>
        <TutorPanel lessonId={lessonId} courseSlug={courseSlug} quizOpen={quizOpen} onClose={() => setOpen(false)} />
      </aside>
    </>
  );
}
