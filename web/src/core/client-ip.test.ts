import { describe, expect, it } from "vitest";

import { visitorIp } from "./client-ip";

describe("visitorIp", () => {
  it("takes the entry our proxy appended, ignoring what the visitor wrote", () => {
    expect(visitorIp("6.6.6.6, 203.0.113.9", 1)).toBe("203.0.113.9");
    expect(visitorIp("6.6.6.6, 203.0.113.9, 10.1.1.1", 2)).toBe("203.0.113.9");
  });

  it("claims nothing without trusted proxies or a header", () => {
    expect(visitorIp("203.0.113.9", 0)).toBeNull();
    expect(visitorIp(null, 1)).toBeNull();
    expect(visitorIp(" , ", 1)).toBeNull();
  });
});
