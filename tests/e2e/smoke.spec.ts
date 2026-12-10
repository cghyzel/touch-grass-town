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
            ? `rgb(${r * 0.6},${g * 0.6},${b * 0.6})`
            : `rgb(${Math.min(255, r * 1.2)},${Math.min(255, g * 1.2)},${Math.min(255, b * 1.2)})`;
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

test("UI-1: medieval layout has rank, stats, thermometer, town and tabs", async ({ page }) => {
  await freshGame(page);
  await expect(page.getByTestId("rank")).toHaveText("The Hamlet of Touchgrass");
  await expect(page.getByTestId("stats")).toContainText("villagers");
  await expect(page.getByTestId("stats")).toContainText("streak");
  await expect(page.getByTestId("warmth")).toBeVisible();
  await expect(page.getByTestId("season")).toHaveText(/spring/i);
  await expect(page.locator("canvas#town")).toBeVisible();
  for (const name of ["Town", "Chronicle", "Settings"]) {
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

test("UI-4: the town tab shows the next building and has nothing to buy", async ({ page }) => {
  await freshGame(page);
  const next = page.getByTestId("next-building");
  await expect(next).toContainText("Next: Cottage");
  await expect(next).toContainText("0 / 10 growth");
  await expect(next).toContainText("+1.00 per minute of focus");
  await expect(page.getByRole("button", { name: /^(Build|Buy|Upgrade)$/ })).toHaveCount(0);
  await page.getByRole("tab", { name: "Settings" }).click();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "−10 Warmth" }).click();
  await page.getByRole("tab", { name: "Town" }).click();
  await expect(page.locator(".mods")).toContainText("Winter ×0.5");
});

test("UI-6 SAV-4 SAV-5: growth raises buildings, persists across reload, then resets", async ({
  page,
}) => {
  await freshGame(page);
  await page.getByRole("tab", { name: "Settings" }).click();
  await page.getByRole("button", { name: "+20 growth" }).click();
  await page.getByRole("tab", { name: "Town" }).click();
  await expect(page.getByTestId("next-building")).toContainText("Next: Well");
  await expect(page.getByTestId("stats")).toContainText("3");

  await page.waitForTimeout(5_500);
  await page.reload();
  await expect(page.getByTestId("next-building")).toContainText("Next: Well");

  await page.getByRole("tab", { name: "Settings" }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Reset game" }).click();
  await page.getByRole("tab", { name: "Town" }).click();
  await expect(page.getByTestId("next-building")).toContainText("Next: Cottage");
});

test("UI-7: the help button opens a how-to-play tooltip that closes three ways", async ({
  page,
}) => {
  await freshGame(page);
  const help = page.getByRole("button", { name: "How to play" });
  const tip = page.getByTestId("help-tooltip");
  await expect(help).toHaveAttribute("aria-expanded", "false");
  await expect(tip).toBeHidden();

  await help.click();
  await expect(tip).toBeVisible();
  await expect(help).toHaveAttribute("aria-expanded", "true");
  await expect(tip).toContainText(/focus/i);
  await expect(tip).toContainText(/grass/i);
  await expect(tip).toContainText(/streak/i);
  await expect(tip).toContainText(/winter/i);

  await help.click();
  await expect(tip).toBeHidden();

  await help.click();
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();

  await help.click();
  await tip.click(); // tapping inside keeps it open
  await expect(tip).toBeVisible();
  await page.locator("canvas#town").click({ position: { x: 20, y: 20 } });
  await expect(tip).toBeHidden();
  await expect(help).toHaveAttribute("aria-expanded", "false");
});

test("UI-8: the help tooltip credits the author with a portfolio link", async ({ page }) => {
  await freshGame(page);
  await page.getByRole("button", { name: "How to play" }).click();
  const link = page.getByTestId("help-tooltip").getByRole("link", { name: "Chris Ghyzel" });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("href", "https://cghyzel.github.io/");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  await expect(page.getByTestId("help-tooltip")).toContainText("Made by Chris Ghyzel");
});
