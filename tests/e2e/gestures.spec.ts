import { expect, test, type Page } from "@playwright/test";

async function openDebugReplay(page: Page) {
  await page.goto("/?debug");
  await page.getByRole("button", { name: "Use mouse or touch instead" }).click();

  // Disable engage clutch so standalone fixtures execute immediately.
  await page.getByRole("button", { name: /settings/i }).click();
  await page.getByRole("switch", { name: /Engage clutch/i }).click();
  await page.getByRole("button", { name: /Close settings/i }).click();

  await expect(page.getByText("Press D for Debug")).toBeVisible();
  await page.keyboard.press("d");
  const debugPanel = page.getByRole("complementary", { name: "Debug panel" });
  await expect(debugPanel).toBeVisible();
  return debugPanel.locator('input[type="file"][accept=".json"]');
}

test.describe("Gesture fixture replay E2E", () => {
  test("replays point_normal.json cleanly without changing rooms", async ({
    page,
  }) => {
    const fileInput = await openDebugReplay(page);
    await fileInput.setInputFiles("tests/fixtures/point_normal.json");
    await expect(page.getByText("Showroom")).toBeVisible({ timeout: 10_000 });
  });

  test("replays pinch_normal.json cleanly", async ({ page }) => {
    const fileInput = await openDebugReplay(page);
    await fileInput.setInputFiles("tests/fixtures/pinch_normal.json");
    await expect(page.getByRole("complementary", { name: "Debug panel" })).toBeVisible();
  });

  test("replays fist_rotate.json without triggering false room swipe", async ({
    page,
  }) => {
    const fileInput = await openDebugReplay(page);
    await fileInput.setInputFiles("tests/fixtures/fist_rotate.json");
    await expect(page.getByText("select swatch")).toBeHidden({ timeout: 5_000 });
  });

  test("replays swipe_fast.json and advances from Showroom to Materials", async ({
    page,
  }) => {
    const fileInput = await openDebugReplay(page);
    await fileInput.setInputFiles("tests/fixtures/swipe_fast.json");
    await expect(page.getByText("select swatch")).toBeVisible({ timeout: 10_000 });
  });
});
