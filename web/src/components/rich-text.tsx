import type { ReactNode } from "react";

const INLINE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g;

/** Lesson and quiz text is Markdown from the content studio; only **bold** and *italic* are used inline.
 * It is turned into React elements, never into HTML, so content can't inject markup or scripts. */
export function inline(text: string): ReactNode[] {
  return text
    .split(INLINE)
    .filter(Boolean)
    .map((part, i) => {
      if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
      if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) return <em key={i}>{part.slice(1, -1)}</em>;
      return part;
    });
}

/** Paragraphs are separated by a blank line. */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n{2,}/)
        .filter((p) => p.trim())
        .map((paragraph, i) => (
          <p key={i} className="leading-relaxed">
            {inline(paragraph)}
          </p>
        ))}
    </>
  );
}
