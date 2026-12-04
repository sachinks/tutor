import { type APIRequestContext, expect, type Page } from "@playwright/test";

export type Accounts = {
  password: string;
  accounts: { enrolled: string; free: string; waiting: string };
  parent: string;
  teachers: { author: string; reviewer: string; lead: string; ops: string };
};

/** Resets the three e2e students (apps/demo/e2e.py) and returns their logins. Call at the start of every test. */
export async function resetAccounts(request: APIRequestContext): Promise<Accounts> {
  const response = await request.post("/api/v1/dev/e2e/reset");
  expect(response.ok(), "dev tools must be on: DEBUG and TUTOR_DEV_TOOLS=true").toBeTruthy();
  return (await response.json()) as Accounts;
}

export async function logIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email or mobile").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "log in" }).click();
  await expect(page).toHaveURL(/\/(home|studio|console|teach)$/); // staff land where their work is
}

/** AI Foundations lesson ids by slug, read from the public course page API. */
export async function lessonIds(request: APIRequestContext): Promise<Record<string, string>> {
  const course = await (await request.get("/api/v1/courses/ai-foundations")).json();
  const ids: Record<string, string> = {};
  for (const part of course.modules) for (const lesson of part.lessons) ids[lesson.title] = lesson.id;
  return ids;
}

/** The correct option of each "What is data?" quiz question (demo content, AI Foundations). */
export const WHAT_IS_DATA_ANSWERS = ["Name", "Runs scored in the powerplay", "A table of recorded observations"];

export async function answerQuestion(page: Page, option: string, last = false) {
  await page.getByLabel(option, { exact: true }).check();
  await page.getByRole("button", { name: "check" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.getByRole("button", { name: last ? "see results" : "next question" }).click();
}

/** A fresh Indian mobile number (10 digits starting with 9) for sign-ups that must not collide between runs. */
export function randomMobile(): string {
  return "9" + String(Date.now() % 1e6).padStart(6, "0") + String(Math.floor(Math.random() * 1000)).padStart(3, "0");
}

/** The newest text the server "sent" to a contact that matches `pattern` (dev outbox, local and CI only):
 * approval links and one-time codes. Returns the first capture group. */
export async function latestMessage(request: APIRequestContext, mobile: string, pattern: RegExp): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const response = await request.get(`/api/v1/dev/outbox?to=${encodeURIComponent(`+91${mobile}`)}`);
    for (const message of (await response.json()) as { text: string }[]) {
      const match = pattern.exec(message.text);
      if (match?.[1]) return match[1];
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`no message to +91${mobile} matching ${pattern}`);
}
