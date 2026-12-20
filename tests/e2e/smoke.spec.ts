import { expect, test } from "@playwright/test";

test.describe("Aether smoke test", () => {
  test("loads showcase, navigates rooms via keyboard/buttons, toggles debug HUD, and handles camera", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const cspViolations: string[] = [];
    const consoleErrors: string[] = [];
    await page.addInitScript(() => {
      (window as unknown as { __cspViolations: string[] }).__cspViolations = [];
      document.addEventListener("securitypolicyviolation", (e) => {
        (window as unknown as { __cspViolations: string[] }).__cspViolations.push(
          `${e.violatedDirective}:${e.blockedURI}`,
        );
      });
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    await page.goto("/");

    // Welcome card renders on first load; choose mouse/touch to enter showcase
    await expect(page.getByRole("heading", { name: "Lift your hand." })).toBeVisible();
    await page.getByRole("button", { name: "Use mouse or touch instead" }).click();

    // Room navigation & 3D canvas render
    await expect(page.getByRole("navigation", { name: "Rooms" })).toBeVisible();
    await expect(page.getByLabel(/Interactive 3D product showcase/i)).toBeVisible({ timeout: 15_000 });

    // Onboarding renders and can be skipped
    const onboarding = page.getByRole("complementary", { name: "Onboarding guide" });
    await expect(onboarding).toBeVisible();
    await onboarding.getByRole("button", { name: "Skip" }).click();
    await expect(onboarding).toBeHidden();

    // Keyboard arrow navigation switches rooms & updates HintBar
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("select swatch")).toBeVisible();

    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("light orb")).toBeVisible();

    await page.keyboard.press("ArrowLeft");
    await expect(page.getByText("select swatch")).toBeVisible();

    // Debug panel is hidden on public URL
    await expect(page.getByText("Press D for Debug")).toBeHidden();

    // Fake camera permission flow starts and stops cleanly via CameraChip
    await page.getByRole("button", { name: "Enable camera hand tracking" }).click();
    const stopBtn = page.getByRole("button", { name: "Stop camera" });
    await expect(stopBtn).toBeVisible({ timeout: 30_000 });
    await stopBtn.click();
    await expect(
      page.getByRole("button", { name: "Enable camera hand tracking" }),
    ).toBeVisible();

    const violations = await page.evaluate(
      () => (window as unknown as { __cspViolations: string[] }).__cspViolations,
    );
    // Keep MediaPipe's internal telemetry request blocked by connect-src 'self' blob:;
    // fail on any other CSP violation.
    const unexpectedViolations = violations.filter(
      (v) => v !== "connect-src:https://odml.pa.googleapis.com/v1/log",
    );
    cspViolations.push(...unexpectedViolations);
    expect(cspViolations).toEqual([]);
    const unexpectedErrors = consoleErrors.filter(
      (msg) => !msg.includes("odml.pa.googleapis.com"),
    );
    expect(unexpectedErrors).toEqual([]);

    // Debug panel toggles with D when ?debug is present
    await page.goto("/?debug");
    await expect(page.getByText("Press D for Debug")).toBeVisible();
    await page.keyboard.press("d");
    await expect(page.getByRole("complementary", { name: "Debug panel" })).toBeVisible();
    await page.keyboard.press("d");
    await expect(page.getByRole("complementary", { name: "Debug panel" })).toBeHidden();
  });

  test("replays swipe_fast.json fixture through Debug HUD and changes room", async ({
    page,
  }) => {
    test.setTimeout(30_000);
    await page.goto("/?debug");
    await page.getByRole("button", { name: "Use mouse or touch instead" }).click();

    const onboarding = page.getByRole("complementary", { name: "Onboarding guide" });
    if (await onboarding.isVisible()) {
      await onboarding.getByRole("button", { name: "Skip" }).click();
    }

    // Disable engage clutch so a bare swipe fixture executes immediately.
    await page.getByRole("button", { name: /settings/i }).click();
    await page.getByRole("switch", { name: /Engage clutch/i }).click();
    await page.getByRole("button", { name: /Close settings/i }).click();

    await expect(page.getByText("Press D for Debug")).toBeVisible();
    await page.keyboard.press("d");
    const debugPanel = page.getByRole("complementary", { name: "Debug panel" });
    await expect(debugPanel).toBeVisible();

    const fileInput = debugPanel.locator('input[type="file"][accept=".json"]');
    await fileInput.setInputFiles("tests/fixtures/swipe_fast.json");

    // Swipe right advances from Room 1 (Showroom) to Room 2 (Materials)
    await expect(page.getByText("select swatch")).toBeVisible({ timeout: 10_000 });
  });

  test("keeps all material swatches inside a mobile portrait viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/#room=2");
    await page.getByRole("button", { name: "Use mouse or touch instead" }).click();

    const group = page.getByRole("group", { name: "Material presets" });
    await expect(group).toBeVisible();
    const buttons = group.getByRole("button");
    const count = await buttons.count();
    expect(count).toBeGreaterThanOrEqual(4);

    for (let i = 0; i < count; i += 1) {
      const box = await buttons.nth(i).boundingBox();
      expect(box, `swatch button ${String(i)} should have a bounding box`).not.toBeNull();
      if (!box) continue;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      expect(box.y + box.height).toBeLessThanOrEqual(844);
    }
  });
});
