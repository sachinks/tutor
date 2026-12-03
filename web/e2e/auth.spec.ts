import { expect, test } from "@playwright/test";

import { lessonIds, logIn, resetAccounts } from "./helpers";

test("pages behind login send visitors to /login; log in and out", async ({ page, request }) => {
  const { password, accounts } = await resetAccounts(request);
  await page.goto("/home");
  await expect(page).toHaveURL(/\/login$/);

  await logIn(page, accounts.enrolled, password);
  await expect(page.getByRole("heading", { name: "hello, Enid" })).toBeVisible();

  await page.getByRole("button", { name: "log out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/home");
  await expect(page).toHaveURL(/\/login$/);
});

test("a wrong password shows the server's message", async ({ page, request }) => {
  const { accounts } = await resetAccounts(request);
  await page.goto("/login");
  await page.getByLabel("Email or mobile").fill(accounts.enrolled);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "log in" }).click();
  await expect(page.locator("form").getByRole("alert")).toBeVisible(); // not Next.js's route announcer
  await expect(page).toHaveURL(/\/login$/);
});

test("a session that ends mid-quiz sends the student to log in (any 401)", async ({ page, request, context }) => {
  const { password, accounts } = await resetAccounts(request);
  const ids = await lessonIds(request);
  await logIn(page, accounts.enrolled, password);
  await page.goto(`/lessons/${ids["What is data?"]}/quiz`);
  await page.getByLabel("Name", { exact: true }).check();
  // The tutor beside the quiz loads its own data; let it finish, so the 401 comes from the student's click.
  await expect(page.getByText(/questions left today/)).toBeVisible();

  await context.clearCookies(); // the session ends (logged out elsewhere, expired, password changed)
  await page.getByRole("button", { name: "check" }).click();
  await expect(page).toHaveURL(/\/login$/);
});
