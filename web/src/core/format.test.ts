import { describe, expect, it } from "vitest";

import { formatRupees, plural } from "./format";

describe("formatRupees", () => {
  it("drops decimals for whole rupees and groups the Indian way", () => {
    expect(formatRupees(149900)).toBe("₹1,499");
    expect(formatRupees(12345600)).toBe("₹1,23,456");
  });

  it("keeps paise when there are any", () => {
    expect(formatRupees(4950)).toBe("₹49.50");
  });
});

describe("plural", () => {
  it("adds an s except for one", () => {
    expect(plural(1, "day")).toBe("1 day");
    expect(plural(0, "day")).toBe("0 days");
    expect(plural(3, "lesson")).toBe("3 lessons");
  });
});
