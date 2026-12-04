import { expect, test } from "@playwright/test";

import { logIn, resetAccounts } from "./helpers";

// D67: a student finds a live class, a parent pays in the demo checkout, the seat is theirs and the next class shows.
test("a student asks to join a centre batch, the parent pays, and the next class appears on home", async ({
  page,
  browser,
  request,
}) => {
  const { password, accounts, parent } = await resetAccounts(request);
  await logIn(page, accounts.free, password);
  await page.getByRole("link", { name: "Live classes" }).click();
  await page.getByRole("link", { name: /Science Class 8 · Salt Lake centre/ }).click();
  await expect(page.getByText("Sector V, Salt Lake")).toBeVisible();
  await page.getByRole("button", { name: "Ask a parent to unlock" }).click();
  await expect(page.getByText("Request sent to your parent")).toBeVisible();

  const context = await browser.newContext();
  const p = await context.newPage();
  await logIn(p, parent, password);
  await p.getByRole("link", { name: "Review and pay" }).click();
  await p.getByRole("radio", { name: /UPI/ }).check();
  await p.getByRole("button", { name: "Pay ₹2,499" }).click();
  await expect(p.getByRole("heading", { name: "Payment successful" })).toBeVisible();
  await context.close();

  await page.reload();
  await expect(page.getByText("You're in this batch")).toBeVisible();
  await page.goto("/home");
  const next = page.getByText("Next live class").locator("..").locator("..");
  await expect(next).toContainText("Science Class 8 · Salt Lake centre");
  await expect(next).toContainText("Room 2");
});
