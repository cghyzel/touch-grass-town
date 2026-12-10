import { expect, test, type Page } from "@playwright/test";

async function swReady(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
}

test("PWA-1: serves a manifest with standalone display, base-path scope and icons", async ({
  page,
  request,
}) => {
  await page.goto("./");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBeTruthy();
  const url = new URL(href!, page.url()).toString();
  const manifest = await (await request.get(url)).json();
  expect(manifest).toMatchObject({
    name: "Touch Grass Town",
    short_name: "Grass Town",
    start_url: "/touch-grass-town/",
    scope: "/touch-grass-town/",
    display: "standalone",
  });
  expect(manifest.theme_color).toMatch(/^#/);
  expect(manifest.background_color).toMatch(/^#/);
  const sizes = manifest.icons.map(
    (i: { sizes: string; purpose?: string }) => `${i.sizes}:${i.purpose ?? "any"}`,
  );
  expect(sizes).toEqual(expect.arrayContaining(["192x192:any", "512x512:any", "512x512:maskable"]));
  for (const icon of manifest.icons) {
    const res = await request.get(new URL(icon.src, url).toString());
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
  }
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  expect((await request.get(new URL(apple!, page.url()).toString())).status()).toBe(200);
});

test("PWA-2: after one visit the app loads offline", async ({ page, context }) => {
  await page.goto("./");
  await swReady(page);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId("rank")).toHaveText(/of Touchgrass/);
  await expect(page.getByRole("button", { name: "Start focus" })).toBeVisible();
  await context.setOffline(false);
});

test("PWA-3: an update banner offers a reload", async ({ page }) => {
  await page.goto("./?debug=1");
  await expect(page.getByTestId("update-banner")).toBeHidden();
  await page.getByRole("tab", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Simulate update" }).click();
  const banner = page.getByTestId("update-banner");
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("A new version is ready");
  await expect(banner.getByRole("button", { name: "Reload" })).toBeVisible();
});

test("PWA-4: asks the browser for persistent storage", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __persistCalls: number };
    w.__persistCalls = 0;
    if (navigator.storage) {
      navigator.storage.persist = async () => {
        w.__persistCalls++;
        return true;
      };
    }
  });
  await page.goto("./");
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __persistCalls: number }).__persistCalls),
    )
    .toBeGreaterThan(0);
});

test("PWA-5: timer-end notifications go through the service worker", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __shown: string[] };
    w.__shown = [];
    class FakeNotification {
      static permission = "granted";
      static requestPermission = async () => "granted";
    }
    (window as unknown as { Notification: unknown }).Notification = FakeNotification;
    ServiceWorkerRegistration.prototype.showNotification = async function (title: string) {
      w.__shown.push(title);
    };
  });
  await page.goto("./?debug=1");
  await swReady(page);
  await page.getByRole("tab", { name: "Settings" }).click();
  await page.getByLabel("Focus minutes", { exact: true }).fill("2");
  await page.getByLabel("Focus minutes", { exact: true }).press("Tab");
  await page.getByLabel("Notify when a timer ends").check();
  await page.getByRole("button", { name: "Start focus" }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __shown: string[] }).__shown), {
      timeout: 10_000,
    })
    .toContainEqual(expect.stringMatching(/touch grass/i));
});
