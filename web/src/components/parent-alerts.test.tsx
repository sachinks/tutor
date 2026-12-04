import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render as rtlRender, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as parent from "@/core/parent";

import { ParentAlerts } from "./parent-alerts";

const render = (ui: React.ReactElement) =>
  rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

const safety: parent.ParentAlert = {
  kind: "safety",
  tone: "warn",
  child_id: "c1",
  child_name: "Esha Enrolled",
  title: "A chat with the AI tutor needs your attention",
  body: "Esha wrote something…",
  href: "/children/c1#ai-tutor",
  at: null,
};
const waiting: parent.ParentAlert = { ...safety, kind: "waiting", child_id: "c2", title: "Wasim is waiting", href: null };

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(parent, "useParentAlerts").mockReturnValue({ data: [safety, waiting] } as never);
});

describe("ParentAlerts", () => {
  it("lists every child's alerts on home, linking where there is something to open", () => {
    render(<ParentAlerts />);
    expect(screen.getByRole("link", { name: /needs your attention/ })).toHaveAttribute("href", "/children/c1#ai-tutor");
    expect(screen.getByText("Wasim is waiting")).toBeInTheDocument();
  });

  it("on a child's page shows only that child, linking within the page", () => {
    render(<ParentAlerts childId="c1" />);
    expect(screen.getByRole("link", { name: /needs your attention/ })).toHaveAttribute("href", "#ai-tutor");
    expect(screen.queryByText("Wasim is waiting")).not.toBeInTheDocument();
  });
});
