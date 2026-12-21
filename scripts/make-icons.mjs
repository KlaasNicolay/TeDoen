// Maakt de app-iconen (PNG): een wit vinkje op een paars vlak.
// Draaien met: NODE_PATH=$(npm root -g) node scripts/make-icons.mjs (vereist Playwright)
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');

const PURPLE = '#692fc2';
const check = (scale) => `
  <g transform="translate(32 32) scale(${scale}) translate(-32 -32)">
    <path d="M18 33l9 9 19-20" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;

// Volledig gevuld vlak: iOS en Android snijden zelf de hoeken af. Een kleinere schaal houdt het
// vinkje binnen de veilige zone van Android.
const full = (scale) => (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="${PURPLE}"/>${check(scale)}
</svg>`;

const rounded = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="${PURPLE}"/>${check(1)}
</svg>`;

const targets = [
  ['public/apple-touch-icon.png', 180, full(0.95)],
  ['public/icon-maskable-512.png', 512, full(0.7)],
  ['public/icon-192.png', 192, rounded],
  ['public/icon-512.png', 512, rounded],
];

const browser = await chromium.launch();
for (const [file, size, draw] of targets) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:transparent">${draw(size)}</body>`);
  await page.screenshot({ path: file, omitBackground: true });
  await page.close();
}
await browser.close();
console.log('Iconen gemaakt');
