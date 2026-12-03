import { type Browser, expect, type Page, test } from "@playwright/test";

import { latestMessage, randomMobile } from "./helpers";

const PASSWORD = "Signup-Pass-2026"; // e2e-only accounts with fresh mobile numbers, never demo people

/** A student signs up with a parent's mobile and lands on the waiting screen; returns the approval token. */
async function signUpStudent(page: Page, request: import("@playwright/test").APIRequestContext, name: string) {
  const student = randomMobile();
  const parent = randomMobile();
  await page.goto("/signup");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Your email or mobile").fill(student);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Class").selectOption("8");
  await page.getByLabel("Board").selectOption("CBSE");
  await page.getByLabel("City").fill("Kolkata");
  await page.getByLabel("Parent's mobile or email").fill(parent);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByText(/A parent needs to approve your account/)).toBeVisible();
  const token = await latestMessage(request, parent, /\/approve\/([A-Za-z0-9_-]+)/);
  return { student, parent, token };
}

/** The parent opens the link in their own browser (a separate session from the child's). */
async function parentPage(browser: Browser, token: string) {
  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const page = await context.newPage();
  await page.goto(`/approve/${token}`);
  return page;
}

test("a student signs up, a parent approves through the link, and the student can start", async ({
  page,
  browser,
  request,
}) => {
  const { student, parent, token } = await signUpStudent(page, request, "Riya Signup");

  // The student confirms their own mobile with the code sent at sign-up.
  await expect(page.getByRole("heading", { name: "Confirm your mobile" })).toBeVisible();
  await page.getByLabel("Code").fill(await latestMessage(request, student, /code is (\d{6})/));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByRole("heading", { name: "Confirm your mobile" })).toHaveCount(0);

  const p = await parentPage(browser, token);
  await expect(p.getByRole("heading", { name: "Approve Riya's account" })).toBeVisible();
  await p.getByLabel("Your name").fill("Parent Signup");
  await p.getByLabel("Your mobile or email").fill(parent);
  await p.getByLabel("Password").fill(PASSWORD);
  await p.getByRole("button", { name: "Create parent account" }).click();

  const code = await latestMessage(request, parent, /code is (\d{6})/);
  await p.getByLabel("Code").fill(code);
  await p.getByRole("button", { name: "Verify" }).click();

  await p.getByLabel("You are Riya's").selectOption("mother");
  await p.getByLabel(/I am Riya's parent or guardian/).check();
  await p.getByRole("button", { name: /Approve and let Riya start/ }).click();
  await expect(p.getByRole("heading", { name: "Riya can start learning now" })).toBeVisible();

  await page.reload(); // the student's own session: approved now
  await expect(page.getByRole("heading", { name: "My courses" })).toBeVisible();
  await expect(page.getByText(/A parent needs to approve your account/)).toHaveCount(0);

  // A new student has no courses yet: the catalogue opens on their class and leads to a free chapter.
  await page.getByRole("link", { name: "Browse courses" }).click();
  await expect(page.getByLabel("Class")).toHaveValue("8");
  await page.getByRole("link", { name: /Mathematics · Class 8/ }).click();
  await page.getByRole("link", { name: "What are rational numbers?" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "What are rational numbers?" })).toBeVisible();
  await page.goto("/home");
  await expect(page.getByRole("link", { name: /Mathematics · Class 8/ })).toBeVisible();
  // Today suggests the free chapter they opened (D52), not "nothing planned".
  await expect(page.getByRole("heading", { level: 2, name: "What are rational numbers?" })).toBeVisible();
});

test("a parent who didn't expect the link can report and block it", async ({ page, browser, request }) => {
  const { token } = await signUpStudent(page, request, "Kiran Report");

  const p = await parentPage(browser, token);
  await p.getByRole("button", { name: "Report this request" }).click();
  await expect(p.getByRole("heading", { name: "Request blocked" })).toBeVisible();

  await p.reload(); // the link no longer works
  await expect(p.getByRole("heading", { name: "This link can't be used any more" })).toBeVisible();
  await page.reload(); // and the student is still waiting
  await expect(page.getByText(/A parent needs to approve your account/)).toBeVisible();
});
