import { type APIRequestContext, type Browser, expect, type Page, test } from "@playwright/test";

import { latestMessage, randomMobile, resetAccounts } from "./helpers";

const PASSWORD = "Signup-Pass-2026"; // e2e-only accounts with fresh mobile numbers, never demo people

// Each journey creates several accounts: start with fresh rate-limit counters (dev-only reset), as a new visitor would.
test.beforeEach(async ({ request }) => {
  await resetAccounts(request);
});

/** A student signs up with a parent's mobile and lands on the waiting screen; returns the approval token. */
async function signUpStudent(page: Page, request: APIRequestContext, name: string) {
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

/** A new parent creates their account on the link page, verifies their mobile and approves the child. */
async function approveAsNewParent(p: Page, request: APIRequestContext, parent: string, child: string) {
  await expect(p.getByRole("heading", { name: `Approve ${child}'s account` })).toBeVisible();
  await p.getByLabel("Your name").fill(`Parent of ${child}`);
  await p.getByLabel("Your mobile or email").fill(parent);
  await p.getByLabel("Password").fill(PASSWORD);
  await p.getByRole("button", { name: "Create parent account" }).click();

  const code = await latestMessage(request, parent, /code is (\d{6})/);
  await p.getByLabel("Code").fill(code);
  await p.getByRole("button", { name: "Verify" }).click();

  await p.getByLabel(`You are ${child}'s`).selectOption("mother");
  await p.getByLabel(new RegExp(`I am ${child}'s parent or guardian`)).check();
  await p.getByRole("button", { name: `Approve and let ${child} start` }).click();
  await expect(p.getByRole("heading", { name: `${child} can start learning now` })).toBeVisible();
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
  await approveAsNewParent(p, request, parent, "Riya");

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

test("a parent sees their child on the dashboard and can pause and turn the account back on", async ({
  page,
  browser,
  request,
}) => {
  const { parent, token } = await signUpStudent(page, request, "Dev Dashboard");
  const p = await parentPage(browser, token);
  await approveAsNewParent(p, request, parent, "Dev");

  await p.getByRole("link", { name: "See Dev's progress" }).click();
  await expect(p.getByRole("heading", { name: "Your children" })).toBeVisible();
  await expect(p.getByText("0 chapters finished · 0 courses · no streak yet")).toBeVisible();
  await p.getByRole("link", { name: /Dev Dashboard/ }).click();
  await expect(p.getByRole("heading", { level: 1, name: "Dev Dashboard" })).toBeVisible();
  await expect(p.getByText("Learning", { exact: true })).toBeVisible();

  await p.getByRole("button", { name: "Pause Dev's account" }).click();
  await p.getByRole("button", { name: "Pause the account" }).click();
  await expect(p.getByRole("status")).toHaveText("Dev's account is paused.");
  await expect(p.getByText("Paused", { exact: true })).toBeVisible();

  await page.goto("/home"); // the child's own session is stopped at once
  await expect(page.getByText(/Your account is paused/)).toBeVisible();

  await p.getByRole("button", { name: "Turn the account back on" }).click(); // consent again: read and tick (D54)
  await expect(p.getByLabel("Consent text")).toBeVisible();
  await p.getByLabel(/I am Dev's parent or guardian/).check();
  await p.getByRole("button", { name: "Agree and turn it on" }).click();
  await expect(p.getByText("Learning", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "My courses" })).toBeVisible();
});

test("a parent adds a child directly and the child can log in and start at once", async ({ page, browser, request }) => {
  const { parent, token } = await signUpStudent(page, request, "Isha First"); // gives us a verified parent
  const p = await parentPage(browser, token);
  await approveAsNewParent(p, request, parent, "Isha");
  await p.goto("/home");

  const child = randomMobile();
  await p.getByRole("link", { name: "Add a child" }).click();
  await p.getByLabel("Child's name").fill("Kabir Added");
  await p.getByLabel("Child's email or mobile").fill(child);
  await p.getByLabel("Password for your child").fill(PASSWORD);
  await p.getByLabel("Class").selectOption("8");
  await p.getByLabel("Board").selectOption("CBSE");
  await p.getByLabel("City").fill("Kolkata");
  await expect(p.getByLabel("Consent text")).toBeVisible();
  await p.getByLabel(/I am this child's parent or guardian/).check();
  await p.getByRole("button", { name: "Add child" }).click();
  await expect(p.getByRole("heading", { level: 1, name: "Kabir Added" })).toBeVisible();
  await expect(p.getByText("Learning", { exact: true })).toBeVisible();

  const kid = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const k = await kid.newPage();
  await k.goto("/login");
  await k.getByLabel("Email or mobile").fill(child);
  await k.getByLabel("Password").fill(PASSWORD);
  await k.getByRole("button", { name: "Log in" }).click();
  await expect(k.getByRole("heading", { name: "My courses" })).toBeVisible(); // active: no approval step
  await expect(k.getByRole("heading", { name: "Confirm your mobile" })).toBeVisible();
  await k.getByLabel("Code").fill(await latestMessage(request, child, /code is (\d{6})/));
  await k.getByRole("button", { name: "Verify" }).click();
  await expect(k.getByRole("heading", { name: "Confirm your mobile" })).toHaveCount(0);
});

test("a student asks to unlock a course, the parent pays in the demo checkout, and the course opens", async ({
  page,
  browser,
  request,
}) => {
  const { parent, token } = await signUpStudent(page, request, "Nia Unlock");
  const p = await parentPage(browser, token);
  await approveAsNewParent(p, request, parent, "Nia");

  await page.goto("/courses/mathematics-class-8");
  await expect(page.getByRole("link", { name: "Solving linear equations" })).toHaveCount(0); // locked
  await page.getByRole("button", { name: "Ask a parent to unlock" }).click();
  await expect(page.getByText("Request sent to your parent")).toBeVisible();

  await p.goto("/home");
  await expect(p.getByText("Nia asked to unlock Mathematics · Class 8")).toBeVisible();
  await p.getByRole("link", { name: "Review and pay" }).click();
  await expect(p.getByText(/Demo checkout: no money moves/)).toBeVisible();
  await p.getByRole("radio", { name: /Debit or credit card/ }).check();
  await p.getByRole("button", { name: "Pay ₹999" }).click();
  await expect(p.getByRole("heading", { name: "Payment successful" })).toBeVisible();
  await p.getByRole("link", { name: "View receipt" }).click();
  await expect(p.getByRole("heading", { name: "Receipt" })).toBeVisible();
  await expect(p.getByText(/Demo payment: no money was charged/)).toBeVisible();

  await page.reload(); // the student's own session: the whole course is open now
  await expect(page.getByRole("link", { name: "Solving linear equations" })).toBeVisible();
  await expect(page.getByText("Request sent to your parent")).toHaveCount(0);
});
