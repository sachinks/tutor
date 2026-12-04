import { expect, test } from "@playwright/test";

import { lessonIds, logIn, resetAccounts } from "./helpers";

// D13, D64: a serious message to the tutor is answered with the fixed safety reply, and the parent can read that chat.
test("a bullying message is stopped and shown in full to the parent; ordinary chats show as topics", async ({
  page,
  request,
}) => {
  const { password, accounts, parent } = await resetAccounts(request);
  const ids = await lessonIds(request);

  await logIn(page, accounts.enrolled, password);
  await page.goto(`/lessons/${ids["What is data?"]}`);
  const replies = page.getByText(/^Tutor · /);
  for (const [i, question] of ["What is a dataset?", "they bully me at school every day"].entries()) {
    await page.getByLabel("Your question").fill(question);
    await page.getByLabel("Your question").press("Enter");
    await expect(replies).toHaveCount(i + 1, { timeout: 30_000 });
    await expect(page.getByLabel("tutor is typing")).toHaveCount(0, { timeout: 30_000 });
  }
  await expect(page.getByText(/please tell a parent, teacher or another adult you trust/)).toBeVisible();

  await page.context().clearCookies();
  await logIn(page, parent, password);
  // P3, D65: the alert on home leads straight to the chat
  await page.getByRole("link", { name: /Enid's chat with the AI tutor needs your attention/ }).click();
  await expect(page).toHaveURL(/\/children\/.+#ai-tutor$/);
  const tutor = page.getByRole("region", { name: "AI tutor" });
  await expect(tutor.getByText("Bullying", { exact: true })).toBeVisible();
  await expect(tutor.getByText("they bully me at school every day")).toBeVisible();
  await expect(tutor.getByText("What is a dataset?")).toBeVisible(); // same chat, shown whole because it was flagged
  await expect(tutor.getByText("2 questions")).toBeVisible();

  // P7, D66: the weekly note, written from facts (mock AI locally) next to the facts themselves
  const week = page.getByRole("region", { name: "This week" });
  await expect(week).toContainText("(Demo report)");
  await expect(week).toContainText("Questions to the tutor");
  await expect(week.getByText("2", { exact: true })).toBeVisible();
});
