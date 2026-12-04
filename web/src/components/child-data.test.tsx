import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as rtlRender, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as parent from "@/core/parent";

import { ChildData } from "./child-data";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const render = (ui: React.ReactElement) =>
  rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

beforeEach(() => vi.restoreAllMocks());

describe("ChildData", () => {
  it("deletes only after the parent types the child's name", async () => {
    const mutate = vi.fn();
    vi.spyOn(parent, "useDeleteChild").mockReturnValue({ mutate, isPending: false, isError: false } as never);
    render(<ChildData childId="c1" name="Riya" />);
    await userEvent.click(screen.getByRole("button", { name: "Delete Riya's data" }));
    const later = screen.getByRole("button", { name: "Pause now, delete in 30 days" });
    expect(later).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Type Riya to confirm"), "riya");
    await userEvent.click(later);
    expect(mutate.mock.calls[0]?.[0]).toEqual({ confirm: "riya", now: false });
  });

  it("says when the data will be deleted", () => {
    vi.spyOn(parent, "useDeleteChild").mockReturnValue({ mutate: vi.fn(), isPending: false, isError: false } as never);
    render(<ChildData childId="c1" name="Riya" deletesOn="2027-01-03" />);
    expect(screen.getByText(/will be deleted on 3 January 2027/)).toBeInTheDocument();
  });
});
