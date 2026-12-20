import { expect, test } from "@playwright/test";

const ROOMS = [
  { hash: "/#room=1", name: "showroom" },
  { hash: "/#room=2", name: "materials" },
  { hash: "/#room=3", name: "studio" },
] as const;

test.describe("Visual capture across rooms", () => {
  for (const room of ROOMS) {
    test(`captures ${room.name} room cleanly`, async ({ page }, testInfo) => {
      await page.goto(room.hash);
      await page.getByRole("button", { name: "Use mouse or touch instead" }).click();
      await expect(page.getByRole("navigation", { name: "Rooms" })).toBeVisible();

      await page.screenshot({
        fullPage: false,
        path: testInfo.outputPath(`${room.name}-${testInfo.project.name}.png`),
      });
    });
  }
});
