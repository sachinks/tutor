import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { describe, expect, it } from "vitest";

import { ApiError } from "@/core/api";
import { ME_KEY } from "@/core/auth";

import { Providers } from "./providers";

let client: QueryClient | undefined;

function Probe({ status, onClient }: { status: number; onClient: (c: QueryClient) => void }) {
  const queryClient = useQueryClient();
  useEffect(() => onClient(queryClient), [queryClient, onClient]);
  const action = useMutation({
    mutationFn: async () => {
      throw new ApiError(status, "x", "refused");
    },
  });
  return <button onClick={() => action.mutate()}>act</button>;
}

async function run(status: number) {
  render(
    <Providers>
      <Probe status={status} onClient={(c) => {
        client = c;
      }} />
    </Providers>,
  );
  client?.setQueryData(ME_KEY, { full_name: "Esha" });
  await userEvent.click(screen.getByRole("button", { name: "act" }));
}

describe("Providers", () => {
  it("treats a 401 from any request as a logged-out visitor", async () => {
    await run(401);
    await waitFor(() => expect(client?.getQueryData(ME_KEY)).toBeNull());
  });

  it("leaves the session alone for other errors", async () => {
    await run(403);
    await waitFor(() => expect(client?.getMutationCache().getAll()[0]?.state.status).toBe("error"));
    expect(client?.getQueryData(ME_KEY)).toEqual({ full_name: "Esha" });
  });
});
