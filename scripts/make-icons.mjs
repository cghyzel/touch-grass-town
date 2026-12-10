// Renders the app icon SVG to PNGs with Playwright's Chromium. Run: node scripts/make-icons.mjs
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";

/** The scene; `inset` shrinks the castle toward the centre for maskable icons. */
function scene(inset, rounded) {
  const k = 1 - inset * 2;
  const t = (v) => 256 + (v - 256) * k; // scale around the centre
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8ec8e8"/><stop offset="1" stop-color="#eaf5f7"/>
    </linearGradient>
    <clipPath id="clip"><rect width="512" height="512" rx="${rounded ? 104 : 0}"/></clipPath>
  </defs>
  <g clip-path="url(#clip)">
    <rect width="512" height="512" fill="url(#sky)"/>
    <circle cx="${t(400)}" cy="${t(110)}" r="${44 * k}" fill="#ffd84a"/>
    <path d="M0 ${t(330)} Q 128 ${t(270)} 256 ${t(310)} T 512 ${t(300)} V512 H0Z" fill="#8cc06e"/>
    <g transform="translate(${256 - 256 * k} ${256 - 256 * k}) scale(${k})">
      <!-- keep -->
      <rect x="176" y="170" width="160" height="190" fill="#a39a8c"/>
      <g fill="#7f776b">
        <rect x="180" y="180" width="36" height="22"/><rect x="258" y="180" width="36" height="22"/>
        <rect x="220" y="230" width="36" height="22"/><rect x="296" y="230" width="36" height="22"/>
        <rect x="180" y="280" width="36" height="22"/><rect x="258" y="280" width="36" height="22"/>
      </g>
      <g fill="#a39a8c">
        <rect x="170" y="140" width="30" height="34"/><rect x="217" y="140" width="30" height="34"/>
        <rect x="265" y="140" width="30" height="34"/><rect x="312" y="140" width="30" height="34"/>
      </g>
      <path d="M226 360 V310 A30 30 0 0 1 286 310 V360Z" fill="#3b2a1a"/>
      <rect x="238" y="58" width="6" height="86" fill="#4a3222"/>
      <path d="M244 60 L314 80 L244 102Z" fill="#7a2e2e"/>
    </g>
    <!-- grass -->
    <path d="M0 ${t(372)} Q 256 ${t(340)} 512 ${t(372)} V512 H0Z" fill="#4d8a34"/>
    <g fill="#6fb04c">
      ${Array.from({ length: 16 }, (_, i) => {
        const x = 16 + i * 32;
        const y = t(430) + (i % 3) * 8;
        return `<path d="M${x} 512 L${x + 6} ${y} L${x + 12} 512Z"/><path d="M${x + 10} 512 L${x + 20} ${y + 24} L${x + 24} 512Z"/>`;
      }).join("")}
    </g>
  </g>
</svg>`;
}

const icons = [
  { file: "icon-192.png", size: 192, svg: scene(0, true) },
  { file: "icon-512.png", size: 512, svg: scene(0, true) },
  { file: "icon-maskable-512.png", size: 512, svg: scene(0.1, false) },
  { file: "apple-touch-icon.png", size: 180, svg: scene(0.04, false) },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const { file, size, svg } of icons) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`,
  );
  writeFileSync(`public/icons/${file}`, await page.screenshot({ omitBackground: true }));
  console.log(`public/icons/${file}`);
}
writeFileSync("public/icons/icon.svg", scene(0, true));
await browser.close();
