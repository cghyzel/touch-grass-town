import { expect, test, type Page } from "@playwright/test";

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

type W = Window & { __prompted: number };

/** Fire a fake beforeinstallprompt like Chrome does. */
async function offerInstall(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as W;
    w.__prompted = 0;
    const e = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(e, {
      prompt: async () => {
        w.__prompted++;
      },
      userChoice: Promise.resolve({ outcome: "dismissed", platform: "web" }),
    });
    window.dispatchEvent(e);
  });
}

async function open(page: Page) {
  await page.goto("./?debug=1");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole("tab", { name: "Settings" }).click();
  await page.getByLabel("Focus minutes", { exact: true }).fill("2");
  await page.getByLabel("Focus minutes", { exact: true }).press("Tab");
}

async function finishFocus(page: Page) {
  await page.getByRole("button", { name: "Start focus" }).click();
  await expect(page.getByRole("button", { name: "Touch grass" })).toBeVisible({ timeout: 10_000 });
}

test("PWA-6: the install banner opens the browser's install dialog", async ({ page }) => {
  await open(page);
  await offerInstall(page);
  const banner = page.getByTestId("install-banner");
  await expect(banner).toBeHidden();
  await finishFocus(page);
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("Install Touch Grass Town");
  await banner.getByRole("button", { name: "Install" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__prompted)).toBe(1);
  await expect(banner).toBeHidden();
});

test("PWA-6: the banner hides once the app is installed", async ({ page }) => {
  await open(page);
  await offerInstall(page);
  await finishFocus(page);
  const banner = page.getByTestId("install-banner");
  await expect(banner).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(banner).toBeHidden();
  await page.getByRole("tab", { name: "Settings" }).click();
  await expect(page.getByRole("button", { name: "Install app" })).toBeHidden();
});

test("PWA-7: iPhones get Add to Home Screen instructions", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    userAgent: IPHONE_UA,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await open(page);
  await finishFocus(page);
  const banner = page.getByTestId("install-banner");
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("Share");
  await expect(banner).toContainText("Add to Home Screen");
  await banner.getByRole("button", { name: "Got it" }).click();
  await expect(banner).toBeHidden();
  await context.close();
});

test("PWA-8: hidden during focus, 'Not now' sticks, Settings can still install", async ({
  page,
}) => {
  await open(page);
  await offerInstall(page);
  await page.getByRole("button", { name: "Start focus" }).click();
  const banner = page.getByTestId("install-banner");
  await expect(banner).toBeHidden();
  await expect(page.getByRole("button", { name: "Touch grass" })).toBeVisible({ timeout: 10_000 });
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Not now" }).click();
  await expect(banner).toBeHidden();

  await page.reload();
  await offerInstall(page);
  await page.waitForTimeout(500);
  await expect(banner).toBeHidden();

  await page.getByRole("tab", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Install app" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__prompted)).toBe(1);
});

test("PWA-8: nothing is offered when already running installed", async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q: string) =>
      q.includes("display-mode: standalone")
        ? ({ ...real(q), matches: true, media: q } as MediaQueryList)
        : real(q);
  });
  await open(page);
  await offerInstall(page);
  await finishFocus(page);
  await page.waitForTimeout(500);
  await expect(page.getByTestId("install-banner")).toBeHidden();
  await expect(page.getByRole("button", { name: "Install app" })).toBeHidden();
});
