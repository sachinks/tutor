import { expect, test } from "@playwright/test";

import { logIn, randomMobile, resetAccounts } from "./helpers";

// T1, T2, A6 (D68): a teacher applies, operations grant a scoped role, and the teacher lands in the studio.
test("a teacher applies, operations approve one role, and the teacher can start writing", async ({ page, browser, request }) => {
  const { password, teachers } = await resetAccounts(request);
  const email = `e2e-teacher-${randomMobile()}@test.tutor`;

  await page.goto("/teach-with-us");
  await page.getByLabel("Full name").fill("Tanvi Test");
  await page.getByLabel("Email or mobile").fill(email);
  await page.getByLabel("Password").fill("Teach-with-us-2026");
  await page.getByLabel("City").fill("Kolkata");
  await page.getByRole("checkbox", { name: "Physics" }).click();
  await page.getByRole("checkbox", { name: "Class 11" }).click();
  await page.getByLabel("Qualifications").fill("M.Sc. Physics");
  await page.getByLabel("Teaching experience").fill("5 years");
  await page.getByLabel("Explain one idea to a student").fill("A metre is how far light goes in a tiny time.");
  await page.getByRole("button", { name: "Send my application" }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByText("Your application to teach")).toBeVisible();
  await expect(page.getByText("Our team reads every application")).toBeVisible();

  const context = await browser.newContext();
  const ops = await context.newPage();
  await logIn(ops, teachers.ops, password);
  await ops.goto("/console/applications");
  await ops.getByRole("button", { name: /Tanvi Test/ }).click();
  await expect(ops.getByText("A metre is how far light goes")).toBeVisible();
  await ops.getByRole("button", { name: "Approve and grant 1" }).click();
  await expect(ops.getByRole("button", { name: /Tanvi Test/ })).toHaveCount(0);
  await context.close();

  await page.goto("/home");
  await expect(page).toHaveURL(/\/studio$/); // an author now: home is the studio
  await expect(page.getByRole("group", { name: "SI units" }).getByRole("button", { name: "Edit lesson" })).toBeVisible();
});
