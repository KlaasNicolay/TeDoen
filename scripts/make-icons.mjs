// Maakt de app-iconen (PNG): een wit rondje met een vinkje op zwart.
// Draaien met: NODE_PATH=$(npm root -g) node scripts/make-icons.mjs (vereist Playwright)
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');

const INK = '#111110';

// `r` is de straal van het rondje in een vlak van 120; kleiner houdt het binnen de veilige zone van Android.
const mark = (r) => `
  <circle cx="60" cy="60" r="${r}" fill="#fff"/>
  <path d="M${60 - r * 0.42} ${60 + r * 0.04}l${r * 0.29} ${r * 0.29}L${60 + r * 0.42} ${60 - r * 0.3}"
    fill="none" stroke="${INK}" stroke-width="${r * 0.2}" stroke-linecap="round" stroke-linejoin="round"/>`;

// Volledig gevuld vlak: iOS en Android snijden zelf de hoeken af.
const full = (r) => (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120">
  <rect width="120" height="120" fill="${INK}"/>${mark(r)}
</svg>`;

const rounded = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120">
  <rect width="120" height="120" rx="27" fill="${INK}"/>${mark(34)}
</svg>`;

const targets = [
  ['public/apple-touch-icon.png', 180, full(34)],
  ['public/icon-maskable-512.png', 512, full(27)],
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
