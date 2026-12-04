import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { ActivityChart } from "./activity-chart";

describe("ActivityChart", () => {
  const days = ["2026-12-02", "2026-12-03", "2026-12-04"];

  it("names the series and total for screen readers and switches to a table", async () => {
    render(<ActivityChart title="Lessons finished" days={days} values={[2, 0, 5]} />);
    expect(screen.getByRole("img", { name: "Lessons finished, last 3 days, 7 in total" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Table" }));
    const rows = screen.getAllByRole("row");
    expect(rows).toHaveLength(4); // header + 3 days
    expect(rows[3]).toHaveTextContent("5");
  });
});
