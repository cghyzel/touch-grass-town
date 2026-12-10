import { expect, test, type Page } from "@playwright/test";

/** Make a PNG of the given colour (with a little noise) inside the page and return its bytes. */
async function pngOf(page: Page, rgb: [number, number, number], seed: number): Promise<Buffer> {
  const b64 = await page.evaluate(
    ([r, g, b, seed]) => {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, 0, 128, 128);
      // Deterministic blotches so different seeds give different hashes.
      let x = seed * 9301 + 49297;
      for (let i = 0; i < 40; i++) {
        x = (x * 9301 + 49297) % 233280;
        const px = (x / 233280) * 128;
        x = (x * 9301 + 49297) % 233280;
        const py = (x / 233280) * 128;
        ctx.fillStyle =
          i % 2
            ? `rgb(${r * 0.5},${g * 0.6},${b * 0.5})`
            : `rgb(${r},${Math.min(255, g * 1.2)},${b})`;
        ctx.fillRect(px, py, 24, 24);
      }
      return c.toDataURL("image/png").split(",")[1];
    },
    [...rgb, seed] as const,
  );
  return Buffer.from(b64, "base64");
}

async function freshGame(page: Page) {
  await page.goto("./?debug=1");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

async function quickTimers(page: Page) {
  await page.getByRole("tab", { name: "Settings" }).click();
  await page.getByLabel("Focus minutes", { exact: true }).fill("2");
  await page.getByLabel("Focus minutes", { exact: true }).press("Tab");
  await page.getByLabel("Break minutes", { exact: true }).fill("30");
  await page.getByLabel("Break minutes", { exact: true }).press("Tab");
}

async function intoBreak(page: Page) {
  await quickTimers(page);
  await page.getByRole("button", { name: "Start focus" }).click();
  await expect(page.getByRole("button", { name: "Touch grass" })).toBeVisible({ timeout: 10_000 });
}

const warmth = (page: Page) =>
  page
    .getByTestId("warmth")
    .getAttribute("data-value")
    .then((v) => Number(v));

test("UI-1: mobile layout has resources, thermometer, town and tabs", async ({ page }) => {
  await freshGame(page);
  await expect(page.getByTestId("resources")).toBeVisible();
  await expect(page.getByTestId("warmth")).toBeVisible();
  await expect(page.getByTestId("season")).toHaveText(/spring/i);
  await expect(page.locator("canvas#town")).toBeVisible();
  for (const name of ["Build", "Log", "Settings"]) {
    await expect(page.getByRole("tab", { name })).toBeVisible();
  }
});

test("UI-2: timer controls follow the phase", async ({ page }) => {
  await freshGame(page);
  await quickTimers(page);
  await page.getByRole("button", { name: "Start focus" }).click();
  await expect(page.getByRole("button", { name: "Give up" })).toBeVisible();
  await expect(page.getByTestId("countdown")).toHaveText(/^\d+:\d\d$/);
  await expect(page.getByRole("button", { name: "Touch grass" })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: "End break" })).toBeVisible();
  await page.getByRole("button", { name: "End break" }).click();
  await expect(page.getByRole("button", { name: "Start focus" })).toBeVisible();
});

test("UI-5 GRS-8: a grass photo is checked, shown and rewarded; grey is rejected", async ({
  page,
}) => {
  await freshGame(page);
  await intoBreak(page);
  const input = page.locator("#grass-input");

  await input.setInputFiles({
    name: "wall.png",
    mimeType: "image/png",
    buffer: await pngOf(page, [120, 120, 125], 1),
  });
  await expect(page.getByTestId("grass-result")).toContainText(/doesn't look like enough grass/i);
  await expect(page.getByTestId("grass-result")).toContainText(/0% green/);
  await page.getByRole("button", { name: "Close" }).click();

  const before = await warmth(page);
  await input.setInputFiles({
    name: "lawn.png",
    mimeType: "image/png",
    buffer: await pngOf(page, [60, 150, 45], 2),
  });
  await expect(page.getByTestId("grass-result")).toContainText(/touched grass/i);
  await expect(page.getByTestId("grass-result")).toContainText(/\d+% green/);
  await expect(page.locator("canvas#grass-preview")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  expect(await warmth(page)).toBeGreaterThan(before + 20);
});

test("UI-3 UI-6: debug warmth controls drive the season", async ({ page }) => {
  await freshGame(page);
  await page.getByRole("tab", { name: "Settings" }).click();
  await expect(page.getByTestId("debug-panel")).toBeVisible();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "−10 Warmth" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-season", "winter");
  await expect(page.getByTestId("season")).toHaveText(/winter/i);
  for (let i = 0; i < 6; i++) await page.getByRole("button", { name: "+10 Warmth" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-season", "summer");

  await page.goto("./");
  await expect(page.getByTestId("debug-panel")).toHaveCount(0);
});

test("UI-4 SAV-4 SAV-5: build, persist across reload, then reset", async ({ page }) => {
  await freshGame(page);
  await page.getByRole("tab", { name: "Build" }).click();
  const lumber = page.getByTestId("build-lumber");
  await expect(lumber).toContainText("Lumber mill");
  await expect(lumber).toContainText("25");
  await expect(page.getByTestId("build-market")).toHaveCount(0);
  await lumber.getByRole("button", { name: "Build" }).click();
  await expect(lumber).toContainText("Owned 1");
  // Gold is now 5: a Hut (18 Gold) cannot be afforded.
  await expect(page.getByTestId("build-hut").getByRole("button", { name: "Build" })).toBeDisabled();

  await page.waitForTimeout(5_500);
  await page.reload();
  await page.getByRole("tab", { name: "Build" }).click();
  await expect(page.getByTestId("build-lumber")).toContainText("Owned 1");

  await page.getByRole("tab", { name: "Settings" }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Reset game" }).click();
  await page.getByRole("tab", { name: "Build" }).click();
  await expect(page.getByTestId("build-lumber")).toContainText("Owned 0");
});
