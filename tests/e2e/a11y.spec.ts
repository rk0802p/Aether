import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("Accessibility (axe)", () => {
  test("welcome, main showcase, and settings drawer have no serious/critical violations", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Lift your hand." })).toBeVisible();

    const welcomeScan = await new AxeBuilder({ page }).analyze();
    const welcomeSerious = welcomeScan.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(welcomeSerious, JSON.stringify(welcomeSerious, null, 2)).toEqual([]);

    await page.getByRole("button", { name: "Use mouse or touch instead" }).click();
    await expect(page.getByRole("navigation", { name: "Rooms" })).toBeVisible();

    const mainScan = await new AxeBuilder({ page }).analyze();
    const mainSerious = mainScan.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(mainSerious, JSON.stringify(mainSerious, null, 2)).toEqual([]);

    const onboarding = page.getByRole("complementary", { name: "Onboarding guide" });
    if (await onboarding.isVisible()) {
      await onboarding.getByRole("button", { name: "Skip" }).click();
    }

    await page.getByRole("button", { name: /settings/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();

    const settingsScan = await new AxeBuilder({ page }).analyze();
    const settingsSerious = settingsScan.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(settingsSerious, JSON.stringify(settingsSerious, null, 2)).toEqual([]);
  });
});
