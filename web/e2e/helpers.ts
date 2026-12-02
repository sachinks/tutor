import { type APIRequestContext, expect, type Page } from "@playwright/test";

export type Accounts = { password: string; accounts: { enrolled: string; free: string; waiting: string } };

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
  await expect(page).toHaveURL(/\/home$/);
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
