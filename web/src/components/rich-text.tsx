import type { ReactNode } from "react";

const INLINE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g;

// AI models sometimes wrap maths in TeX ($1/2$, \frac{p}{q}). Nothing here renders TeX, so it is turned into plain
// text a student can read; a lone "$" (a price) is left alone.
const TEX: [RegExp, string][] = [
  [/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1/$2"],
  [/\\times/g, "×"],
  [/\\div/g, "÷"],
  [/\\cdot/g, "·"],
  [/\\le(?![a-z])/g, "≤"],
  [/\\ge(?![a-z])/g, "≥"],
  [/\\neq/g, "≠"],
  [/\$([^$\n]{1,80})\$/g, "$1"],
];

export function plainMaths(text: string): string {
  return TEX.reduce((t, [pattern, plain]) => t.replace(pattern, plain), text);
}

/** Lesson and quiz text is Markdown from the content studio; only **bold** and *italic* are used inline.
 * It is turned into React elements, never into HTML, so content can't inject markup or scripts. */
export function inline(text: string): ReactNode[] {
  return plainMaths(text)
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
