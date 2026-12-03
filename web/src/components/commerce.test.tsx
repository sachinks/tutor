import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Providers } from "@/components/providers";
import { api } from "@/core/api";

import { ParentRequests } from "./parent-requests";
import { UnlockCard } from "./unlock-card";

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });
afterEach(() => vi.restoreAllMocks());

const REQUEST = {
  id: "r1",
  product_type: "course",
  product_id: "c1",
  title: "AI Foundations",
  price_paise: 49900,
  status: "pending",
  created_at: "2026-12-04T02:00:00Z",
  child_id: "k1",
  child_name: "Riya Sen",
};

function routeGet(routes: Record<string, unknown>) {
  return vi.spyOn(api, "GET").mockImplementation((async (path: string) => ok(routes[path] ?? null)) as never);
}

describe("UnlockCard (S7)", () => {
  it("asks a parent to unlock the course", async () => {
    routeGet({ "/api/v1/student/enrolment-requests": [] });
    const post = vi.spyOn(api, "POST").mockResolvedValue(ok(REQUEST) as never);
    render(
      <Providers>
        <UnlockCard courseId="c1" title="AI Foundations" pricePaise={49900} includesTutor />
      </Providers>,
    );
    expect(screen.getByText(/AI tutor and all quizzes for ₹499/)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Ask a parent to unlock" }));
    expect(post).toHaveBeenCalledWith("/api/v1/enrolment-requests", { body: { product_type: "course", product_id: "c1" } });
  });

  it("says the request is with the parent, without a second button", async () => {
    routeGet({ "/api/v1/student/enrolment-requests": [REQUEST] });
    render(
      <Providers>
        <UnlockCard courseId="c1" title="AI Foundations" pricePaise={49900} includesTutor />
      </Providers>,
    );
    expect(await screen.findByText("Request sent to your parent")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("ParentRequests (P4)", () => {
  it("offers to pay or decline a pending request", async () => {
    routeGet({ "/api/v1/parent/requests": [REQUEST], "/api/v1/site": { signup_open: true, demo: true, demo_payments: true } });
    const post = vi.spyOn(api, "POST").mockResolvedValue(ok({ ...REQUEST, status: "declined" }) as never);
    render(
      <Providers>
        <ParentRequests />
      </Providers>,
    );
    expect(await screen.findByText("Riya asked to unlock AI Foundations")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Review and pay" })).toHaveAttribute("href", "/checkout/r1");
    await userEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(post).toHaveBeenCalledWith("/api/v1/parent/requests/{request_id}/decline", {
      params: { path: { request_id: "r1" } },
    });
  });

  it("doesn't offer to pay where payments are off", async () => {
    routeGet({ "/api/v1/parent/requests": [REQUEST], "/api/v1/site": { signup_open: false, demo: true, demo_payments: false } });
    render(
      <Providers>
        <ParentRequests />
      </Providers>,
    );
    expect(await screen.findByText(/Payments aren't available here yet/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Review and pay" })).not.toBeInTheDocument();
  });
});
