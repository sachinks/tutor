import { expect, test } from "@playwright/test";

import { lessonIds, logIn, resetAccounts } from "./helpers";

/** Sends a question and waits until the tutor's reply has arrived and finished streaming (not just until the button
 * is back: that is also true a split second before the reply starts, which hid a real bug on fast machines). */
async function ask(page: import("@playwright/test").Page, question: string) {
  const replies = page.getByText(/^Tutor · /);
  const before = await replies.count();
  await page.getByLabel("Your question").fill(question);
  await page.getByLabel("Your question").press("Enter");
  await expect(replies).toHaveCount(before + 1, { timeout: 30_000 });
  await expect(page.getByLabel("tutor is typing")).toHaveCount(0, { timeout: 30_000 });
}

test("the tutor answers from the lesson and follows up with an example", async ({ page, request }) => {
  const { password, accounts } = await resetAccounts(request);
  const ids = await lessonIds(request);
  await logIn(page, accounts.enrolled, password);
  await page.goto(`/lessons/${ids["What is data?"]}`);
  await expect(page.getByText("50 questions left today")).toBeVisible(); // shown before the first question

  await ask(page, "What is a feature?"); // plural in the lesson ("features"): mock embeddings v2
  const chat = page.locator("[aria-live=polite]");
  await expect(chat).toContainText("features");
  await expect(chat).toContainText("Sources:");
  await expect(chat).not.toContainText("outside this lesson");

  await ask(page, "yes");
  await expect(chat).toContainText("cricket scorecard");
  await expect(page.getByText("48 questions left today")).toBeVisible();
});

test("while the lesson's quiz is open the tutor gives hints only, and stays that way", async ({ page, request }) => {
  const { password, accounts } = await resetAccounts(request);
  const ids = await lessonIds(request);
  await logIn(page, accounts.enrolled, password);
  await page.goto(`/lessons/${ids["What is data?"]}/quiz`);
  await expect(page.getByText("Question 1 of 3")).toBeVisible(); // the attempt is open now

  await page.goto(`/lessons/${ids["What is data?"]}`);
  await expect(page.getByRole("link", { name: "Continue quiz" })).toBeVisible();
  await expect(page.getByText(/Hints only/)).toBeVisible();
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
  await expect(page.getByText("50 questions left today")).toBeVisible();
});
