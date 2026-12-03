import { expect, test } from "@playwright/test";

import { answerQuestion, lessonIds, logIn, resetAccounts, WHAT_IS_DATA_ANSWERS } from "./helpers";

test("home and course page show an enrolled student's courses", async ({ page, request }) => {
  const { password, accounts } = await resetAccounts(request);
  await logIn(page, accounts.enrolled, password);
  const card = page.getByRole("link", { name: /AI Foundations/ });
  await expect(card).toContainText("0/3 lessons");
  await card.click();
  await expect(page).toHaveURL(/\/courses\/ai-foundations$/);
  await expect(page.getByText("enrolled", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "What is data?" })).toBeVisible();
});

test("a quiz starts exactly one attempt, shows the result and updates progress", async ({ page, request }) => {
  const { password, accounts } = await resetAccounts(request);
  const ids = await lessonIds(request);
  let starts = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/quiz/start")) starts += 1;
  });

  await logIn(page, accounts.enrolled, password);
  await page.goto(`/lessons/${ids["What is data?"]}`);
  await page.getByRole("link", { name: "Start quiz" }).click();
  for (const [i, option] of WHAT_IS_DATA_ANSWERS.entries()) {
    await answerQuestion(page, option, i === WHAT_IS_DATA_ANSWERS.length - 1);
  }
  await expect(page.getByText("Your result")).toBeVisible();
  await expect(page.locator("main")).toContainText("3 / 3");

  await page.getByRole("link", { name: "back to course" }).click();
  await expect(page.getByText("1/3 lessons finished")).toBeVisible();
  await expect(page.getByRole("link", { name: "What is data? (finished)" })).toBeVisible();

  await page.goto(`/lessons/${ids["What is data?"]}`);
  await expect(page.getByRole("link", { name: "Start quiz" })).toBeVisible(); // not "continue the quiz"
  expect(starts).toBe(1); // submitting must never start a second attempt (#87 regression)
});

test("a free student can open free lessons only and has no tutor", async ({ page, request }) => {
  const { password, accounts } = await resetAccounts(request);
  const ids = await lessonIds(request);
  await logIn(page, accounts.free, password);

  await page.goto("/courses/mathematics-class-8");
  await expect(page.getByRole("link", { name: "What are rational numbers?" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Solving linear equations" })).toHaveCount(0);
  await expect(page.getByText("locked").first()).toBeVisible();

  await page.goto(`/lessons/${ids["What is data?"]}`);
  await expect(page.getByText("The AI tutor comes with the full course.")).toBeVisible();
  await expect(page.getByLabel("Your question")).toHaveCount(0);
});

test("a student waiting for parent approval sees why they can't start", async ({ page, request }) => {
  const { password, accounts } = await resetAccounts(request);
  await logIn(page, accounts.waiting, password);
  await expect(page.getByText(/A parent needs to approve your account/)).toBeVisible();
});

test("visitors can read a free lesson as a preview", async ({ page, request }) => {
  await resetAccounts(request);
  await page.goto("/courses/ai-foundations");
  await page.getByRole("link", { name: "What is data?" }).click();
  await expect(page.getByRole("heading", { name: "What is data?" })).toBeVisible();
  await expect(page.getByText(/This is a free preview/)).toBeVisible();
});

test("main pages fit a phone screen without sideways scrolling", async ({ page, request }) => {
  const { password, accounts } = await resetAccounts(request);
  const ids = await lessonIds(request);
  await page.setViewportSize({ width: 375, height: 812 });
  await logIn(page, accounts.enrolled, password);
  for (const path of ["/home", "/courses/ai-foundations", `/lessons/${ids["What is data?"]}`]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} is wider than the screen`).toBeLessThanOrEqual(0);
  }
});

test("a student takes the warm-up before a course and sees what to refresh", async ({ page, request }) => {
  const { password, accounts } = await resetAccounts(request);
  await logIn(page, accounts.free, password);
  await page.goto("/courses/mathematics-class-8");
  await page.getByRole("link", { name: /Take the warm-up/ }).click();
  await page.getByRole("button", { name: "Start the warm-up" }).click();
  const result = page.getByRole("heading", { name: "Skills checked" });
  await expect(page.getByText(/question 1 \(at most 12\)/)).toBeVisible();
  for (let i = 0; i < 12 && !(await result.isVisible()); i++) {
    await Promise.all([
      page.waitForResponse((r) => r.url().includes("/warmup/attempts/") && r.request().method() === "POST"),
      page.locator("fieldset button").first().click(),
    ]);
  }
  await expect(result).toBeVisible();
  await expect(page.getByRole("link", { name: /Go to Mathematics · Class 8/ })).toBeVisible();
});
