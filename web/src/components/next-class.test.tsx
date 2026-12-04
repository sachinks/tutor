import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as rtlRender, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as batches from "@/core/batches";

import { NextClass } from "./next-class";

const render = (ui: React.ReactElement) =>
  rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

const session = (minutes: number): batches.LiveSession => ({
  id: "s1",
  batch_title: "Maths Class 8 · Live online",
  batch_slug: "maths-8-live",
  starts_at: new Date(Date.now() + minutes * 60_000).toISOString(),
  duration_minutes: 60,
  status: "scheduled",
  topic: "Rational numbers",
  meeting_url: "https://meet.example.com/x",
  room: null,
  centre: null,
});

beforeEach(() => vi.restoreAllMocks());

describe("NextClass", () => {
  it("shows nothing outside a batch", () => {
    vi.spyOn(batches, "useMySessions").mockReturnValue({ data: [] } as never);
    const { container } = render(<NextClass />);
    expect(container).toBeEmptyDOMElement();
  });

  it("offers the class link, and 'Join now' when it is about to start", () => {
    vi.spyOn(batches, "useMySessions").mockReturnValue({ data: [session(10)] } as never);
    render(<NextClass />);
    expect(screen.getByRole("link", { name: "Join now" })).toHaveAttribute("href", "https://meet.example.com/x");
    expect(screen.getByText(/Rational numbers/)).toBeInTheDocument();
  });

  it("is a plain link a day before", () => {
    vi.spyOn(batches, "useMySessions").mockReturnValue({ data: [session(24 * 60)] } as never);
    render(<NextClass />);
    expect(screen.getByRole("link", { name: "Class link" })).toBeInTheDocument();
  });
});
