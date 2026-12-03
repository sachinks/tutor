import { describe, expect, it } from "vitest";

import { withCitationMarks } from "./citations";

const CITES = [
  { label: "P2", heading: "Features and labels" },
  { label: "P1", heading: "What is data?" },
];

describe("withCitationMarks", () => {
  it("turns [P#] into superscript numbers matching the source chips", () => {
    expect(withCitationMarks("A label is the answer [P2]. Data is facts [P1].", CITES)).toBe(
      "A label is the answer¹. Data is facts².",
    );
    expect(withCitationMarks("Both ideas [P1, P2] matter.", CITES)).toBe("Both ideas²˒¹ matter.");
  });

  it("drops a separate Source line the model added, and unknown markers", () => {
    const raw = "A label is the answer [P2] [P9].\n\nSource: [P2]";
    expect(withCitationMarks(raw, CITES)).toBe("A label is the answer¹.");
    expect(withCitationMarks("Hi.\n**Sources:** [P1], [P2]", CITES)).toBe("Hi.");
  });

  it("hides markers while streaming, including half-typed ones", () => {
    expect(withCitationMarks("A label is the answer [P2] and [P", undefined)).toBe("A label is the answer and");
  });

  it("leaves text without markers alone", () => {
    expect(withCitationMarks("Plain text [not a marker].", CITES)).toBe("Plain text [not a marker].");
  });
});
