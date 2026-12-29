import { expect, test, type Page } from "@playwright/test";

type PerfSnapshot = {
  renderedFrames: number;
  invalidateCalls: number;
  active: boolean;
};

async function readPerf(page: Page): Promise<PerfSnapshot> {
  return page.evaluate(() => {
    const win = window as unknown as {
      __aetherPerfDebug?: () => PerfSnapshot;
    };
    return win.__aetherPerfDebug
      ? win.__aetherPerfDebug()
      : { renderedFrames: 0, invalidateCalls: 0, active: false };
  });
}

async function assertIdleSettles(
  page: Page,
  label: string,
  settleWaitMs = 2000,
): Promise<void> {
  // Wait for animations (CameraRig / Product / Cursor3D) to finish damping.
  await page.waitForTimeout(settleWaitMs);
  await expect
    .poll(
      async () => {
        const a = await readPerf(page);
        await page.waitForTimeout(250);
        const b = await readPerf(page);
        return b.renderedFrames - a.renderedFrames;
      },
      {
        message: `${label}: scene should stop rendering once settled`,
        timeout: 15_000,
      },
    )
    .toBe(0);
  const s0 = await readPerf(page);
  await page.waitForTimeout(1200);
  const s1 = await readPerf(page);
  const deltaFrames = s1.renderedFrames - s0.renderedFrames;
  expect(
    deltaFrames,
    `${label}: expected scene to settle to ~0 rFPS, got ${String(deltaFrames)} frames in 1.2s`,
  ).toBeLessThanOrEqual(1);
}

test.describe("Demand rendering settling", () => {
  test("settles to ~0 rFPS after room switch, material, light, hotspot, and drag", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto("/?debug");
    await page.getByRole("button", { name: "Use mouse or touch instead" }).click();
    const onboarding = page.getByRole("complementary", { name: "Onboarding guide" });
    if (await onboarding.isVisible()) {
      await onboarding.getByRole("button", { name: "Skip" }).click();
    }
    const canvas = page.locator("canvas").first();
    await expect(canvas).toBeVisible({ timeout: 15_000 });
    await assertIdleSettles(page, "initial load", 2500);

    // 1. Hotspot open / close
    const detailsBtn = page.getByRole("button", { name: "Details" });
    await detailsBtn.click();
    const pin = page.getByRole("button", { name: /Annotation: Engineered Upper/i });
    await expect(pin).toBeVisible({ timeout: 5_000 });
    await pin.click();
    await expect(page.getByRole("region", { name: "Engineered Upper" })).toBeVisible();
    await assertIdleSettles(page, "hotspot open");
    await page.keyboard.press("Escape");
    await detailsBtn.click();
    await assertIdleSettles(page, "hotspot close");

    // 2. Room switch -> Materials + material change
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("select swatch")).toBeVisible();
    await assertIdleSettles(page, "room switch to Materials");

    await page.keyboard.press("2");
    await assertIdleSettles(page, "material change");

    // 3. Room switch -> Studio + light change
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("light orb")).toBeVisible();
    await assertIdleSettles(page, "room switch to Studio");

    await page.keyboard.press("2");
    await assertIdleSettles(page, "light change");

    // 4. Back to Showroom + drag lean/spin settle
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await assertIdleSettles(page, "room switch back to Showroom");

    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;
    const startX = box.x + box.width * 0.5;
    const startY = box.y + box.height * 0.5;
    await page.mouse.move(startX, startY);
    await page.waitForTimeout(100);
    await page.mouse.down();
    for (let i = 1; i <= 10; i += 1) {
      await page.mouse.move(startX + i * 16, startY);
      await page.waitForTimeout(20);
    }
    await page.mouse.up();
    await assertIdleSettles(page, "drag lean/spin settle");
  });
});
