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

test("visitors follow the learning path to a programme and see what it bundles", async ({ page }) => {
  await page.goto("/path");
  await expect(page.getByRole("heading", { name: "Build your foundation" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Go further (Frontier AI)" })).toBeVisible();
  await page.getByLabel("Class").selectOption("8");
  await page.getByRole("link", { name: /Class 8 Foundation/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Class 8 Foundation" })).toBeVisible();
  await expect(page.getByText(/courses included/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Science · Class 8/ })).toBeVisible();
});

test("anyone takes the interest check and sees where their interests point", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Take the interest check" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  for (let i = 0; i < 12; i++) {
    await expect(page.getByText(`Question ${i + 1} of 12`)).toBeVisible();
    await page.locator("fieldset button").first().click();
  }
  await expect(page.getByRole("heading", { name: /Your interests point to/ })).toBeVisible();
  await expect(page.getByText("All four areas")).toBeVisible();
});
