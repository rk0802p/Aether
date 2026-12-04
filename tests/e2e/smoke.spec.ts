import { expect, test } from "@playwright/test";

test.describe("Aether smoke test", () => {
  test("loads showcase, navigates rooms via keyboard/buttons, toggles debug HUD, and handles camera", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.goto("/");

    // Header & 3D canvas render
    await expect(page.getByRole("banner").getByText("Aether", { exact: true })).toBeVisible();
    await expect(page.getByRole("img", { name: /Interactive 3D product showcase/i })).toBeVisible();

    // Onboarding renders and can be skipped
    const onboarding = page.getByRole("complementary", { name: "Onboarding guide" });
    await expect(onboarding).toBeVisible();
    await onboarding.getByRole("button", { name: "Skip" }).click();
    await expect(onboarding).toBeHidden();

    // Keyboard arrow navigation switches rooms
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText(/Point \+ dwell or click a swatch/i)).toBeVisible();

    await page.keyboard.press("ArrowRight");
    await expect(page.getByText(/Pinch-drag the light orb/i)).toBeVisible();

    await page.keyboard.press("ArrowLeft");
    await expect(page.getByText(/Point \+ dwell or click a swatch/i)).toBeVisible();

    // Debug panel toggles with D
    await page.keyboard.press("d");
    await expect(page.getByRole("complementary", { name: "Debug panel" })).toBeVisible();
    await page.keyboard.press("d");
    await expect(page.getByRole("complementary", { name: "Debug panel" })).toBeHidden();

    // Fake camera permission flow starts and stops cleanly
    await page.getByRole("button", { name: "Enable camera hand tracking" }).click();
    const stopBtn = page.getByRole("button", { name: "Stop camera" });
    await expect(stopBtn).toBeVisible({ timeout: 30_000 });
    await stopBtn.click();
    await expect(
      page.getByRole("button", { name: "Enable camera hand tracking" }),
    ).toBeVisible();
  });
});
