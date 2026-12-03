import type { Citation } from "./tutor";

const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const superscript = (n: number) => [...String(n)].map((d) => SUPERSCRIPT[Number(d)]).join("");

/** A line that only lists passages, e.g. "Source: [P2]" or "**Sources:** [P1], [P3]". The app lists sources itself. */
const SOURCE_LINE = /^[ \t]*\**sources?\**[ \t]*:\**[ \t]*(\[P\d+(?:[ \t]*,[ \t]*P\d+)*\][ \t,;.]*(?:and[ \t]*)?)+[ \t]*$/gim;
/** One marker group: [P2] or [P1, P3], with the space before it. */
const MARKER = /[ \t]?\[(P\d+(?:\s*,\s*P\d+)*)\]/g;
/** A marker still being typed at the end of a streaming reply. */
const PARTIAL = /[ \t]?\[(?:P\d*(?:\s*,\s*P?\d*)*)?$/;

/**
 * The tutor cites lesson passages as [P1], [P2] (D57). On screen they become superscript numbers matching the
 * numbered source chips under the reply, in the order the citations list them. Markers for passages the reply doesn't
 * list (or before the final event arrives while streaming) are hidden rather than shown raw.
 */
export function withCitationMarks(text: string, citations: Citation[] | undefined): string {
  const number = new Map((citations ?? []).map((c, i) => [c.label, i + 1]));
  return text
    .replace(SOURCE_LINE, "")
    .replace(MARKER, (_, group: string) => {
      const marks = [...new Set(group.split(",").map((l) => number.get(l.trim())))].filter(
        (n): n is number => n !== undefined,
      );
      return marks.length ? marks.map(superscript).join("˒") : "";
    })
    .replace(PARTIAL, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
