import { expect, test } from "@playwright/test";

import { lessonIds, logIn, resetAccounts } from "./helpers";

async function ask(page: import("@playwright/test").Page, question: string) {
  await page.getByLabel("Your question").fill(question);
  await page.getByLabel("Your question").press("Enter");
  await expect(page.getByRole("button", { name: "ask" })).toBeVisible({ timeout: 30_000 }); // reply finished
}

test("the tutor answers from the lesson and follows up with an example", async ({ page, request }) => {
  const { password, accounts } = await resetAccounts(request);
  const ids = await lessonIds(request);
  await logIn(page, accounts.enrolled, password);
  await page.goto(`/lessons/${ids["What is data?"]}`);
  await expect(page.getByText("50 left today")).toBeVisible(); // shown before the first question

  await ask(page, "What is a feature?"); // plural in the lesson ("features"): mock embeddings v2
  const chat = page.locator("[aria-live=polite]");
  await expect(chat).toContainText("features");
  await expect(chat).toContainText("sources:");
  await expect(chat).not.toContainText("outside this lesson");

  await ask(page, "yes");
  await expect(chat).toContainText("cricket scorecard");
  await expect(page.getByText("48 left today")).toBeVisible();
});

test("while the lesson's quiz is open the tutor gives hints only, and stays that way", async ({ page, request }) => {
  const { password, accounts } = await resetAccounts(request);
  const ids = await lessonIds(request);
  await logIn(page, accounts.enrolled, password);
  await page.goto(`/lessons/${ids["What is data?"]}/quiz`);
  await expect(page.getByText("question 1/3")).toBeVisible(); // the attempt is open now

  await page.goto(`/lessons/${ids["What is data?"]}`);
  await expect(page.getByRole("link", { name: "continue the quiz →" })).toBeVisible();
  await expect(page.getByText(/gives hints only/)).toBeVisible();
  await expect(page.getByRole("radio", { name: "explain" })).toBeDisabled();

  await ask(page, "Which column is the label?");
  await expect(page.getByRole("radio", { name: "explain" })).toBeDisabled(); // regression: used to re-enable
  await expect(page.getByRole("radio", { name: "hint" })).toHaveAttribute("aria-checked", "true");
});

test("a failed turn shows the server's message and keeps the daily allowance", async ({ page, request }) => {
  const { password, accounts } = await resetAccounts(request);
  const ids = await lessonIds(request);
  await page.route("**/api/v1/tutor/conversations/*/messages", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code: "feature_unavailable", message: "The AI tutor is switched off right now.", fields: {}, request_id: "e2e" },
      }),
    }),
  );
  await logIn(page, accounts.enrolled, password);
  await page.goto(`/lessons/${ids["What is data?"]}`);
  await ask(page, "What is a dataset?");
  // inside the chat: Next.js also keeps an empty role="alert" (its route announcer) on every page
  await expect(page.locator("[aria-live=polite]").getByRole("alert")).toContainText(
    "The AI tutor is switched off right now.",
  );
  await expect(page.getByText("50 left today")).toBeVisible();
});
