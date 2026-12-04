import { expect, test } from "@playwright/test";

import { logIn, resetAccounts } from "./helpers";

// P8, D69: a parent downloads a child's data, then asks for deletion: the account pauses and the date is shown.
test("a parent downloads a child's data and schedules its deletion", async ({ page, request }) => {
  const { password, parent } = await resetAccounts(request);
  await logIn(page, parent, password);
  await page.getByRole("link", { name: /Fara Free/ }).click();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download all data" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("tutor-data-fara.json");

  await page.getByRole("button", { name: "Delete Fara's data" }).click();
  await page.getByLabel("Type Fara to confirm").fill("Fara");
  await page.getByRole("button", { name: "Pause now, delete in 30 days" }).click();
  await expect(page.getByText(/Fara's data will be deleted on/)).toBeVisible();
  await expect(page.getByText("Paused", { exact: true })).toBeVisible();
});
