import { expect, test } from "@playwright/test";

test("visitors browse courses, filter by class and keep the filter after a reload", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Browse courses" }).click();
  await expect(page).toHaveURL(/\/courses$/);
  await expect(page.getByRole("link", { name: /Physics · Class 11/ })).toBeVisible();

  await page.getByLabel("Class").selectOption("8");
  await expect(page).toHaveURL(/class=8/);
  await expect(page.getByRole("link", { name: /Science · Class 8/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Physics · Class 11/ })).toHaveCount(0);

  await page.reload();
  await expect(page.getByLabel("Class")).toHaveValue("8");
  await page.getByRole("link", { name: /Science · Class 8/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Science · Class 8" })).toBeVisible();
});
