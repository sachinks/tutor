import { expect, type Page, test } from "@playwright/test";

import { logIn, resetAccounts } from "./helpers";

// The e2e teachers hold roles for Physics Class 11 only (apps/demo/e2e.py); the test never publishes.
const LESSON = "SI units";

async function switchTo(page: Page, email: string, password: string) {
  await page.context().clearCookies();
  await logIn(page, email, password);
  await expect(page).toHaveURL(/\/studio$/);
}

test("a lesson goes author → reviewer (changes) → author → reviewer (approve) → lead", async ({ page, request }) => {
  const { password, teachers } = await resetAccounts(request);

  // Author: start a draft, write a section with AI help, send it for review.
  await switchTo(page, teachers.author, password);
  await page.getByRole("group", { name: LESSON }).getByRole("button", { name: "Edit lesson" }).click();
  await expect(page).toHaveURL(/\/studio\/versions\//);
  const versionUrl = page.url();
  await expect(page.getByText("Draft", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add a section" }).click();
  const headings = page.getByLabel(/Section \d+ heading/);
  await headings.last().fill("Units at the market");
  const [assist] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/assist")),
    page.getByRole("button", { name: "Draft with AI" }).last().click(),
  ]);
  expect(assist.status()).toBe(200);
  await expect(page.getByLabel("Text", { exact: true }).last()).toHaveValue(/units at the market/i);
  await expect(page.getByText("AI-assisted draft")).toBeVisible();
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByText("Sent for review.")).toBeVisible();

  // Reviewer: it is in the queue; ask for a change.
  await switchTo(page, teachers.reviewer, password);
  const queue = page.getByRole("region", { name: "Waiting for your review" });
  await queue.getByRole("link", { name: new RegExp(LESSON) }).click();
  await expect(page.getByRole("button", { name: "Approve" })).toBeDisabled();
  await page.getByLabel("Comment for the author").fill("Add one worked example with kilograms.");
  await page.getByRole("button", { name: "Request changes" }).click();
  await expect(page.getByText("Changes requested", { exact: true })).toBeVisible();

  // Author: sees the note, edits, sends again.
  await switchTo(page, teachers.author, password);
  await page.goto(versionUrl);
  await expect(page.getByText("Add one worked example with kilograms.")).toBeVisible();
  await page.getByLabel("Text", { exact: true }).last().fill("A shopkeeper weighs 2 kg of rice: kilogram is the SI unit of mass.");
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByText("Sent for review.")).toBeVisible();

  // Reviewer: all four checks unlock Approve.
  await switchTo(page, teachers.reviewer, password);
  await page.goto(versionUrl);
  await expect(page.getByRole("checkbox")).toHaveCount(4);
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();

  // Lead: it waits in "Ready to publish" with the Publish button (not pressed: the live lesson stays as it is).
  await switchTo(page, teachers.lead, password);
  await page.getByRole("region", { name: "Ready to publish" }).getByRole("link", { name: new RegExp(LESSON) }).click();
  await expect(page.getByRole("button", { name: "Publish" })).toBeEnabled();
});

test("a curriculum lead's console shows the content queues and no money", async ({ page, request }) => {
  const { password, teachers } = await resetAccounts(request);
  await switchTo(page, teachers.lead, password);
  await page.getByRole("link", { name: "Console" }).click();
  await expect(page).toHaveURL(/\/console$/);
  const attention = page.getByRole("region", { name: "Needs attention" });
  await expect(attention).toContainText("Lesson versions waiting for review");
  await expect(attention).not.toContainText("safety");
  await expect(page.getByText("Paid in 30 days")).toHaveCount(0);
  await expect(page.getByRole("img", { name: /Lessons finished, last 14 days/ })).toBeVisible();
});
